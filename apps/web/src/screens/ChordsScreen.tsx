import { useEffect, useMemo, useRef, useState } from "react";
import { Chord, Key, Note } from "tonal";
import { Play, Repeat, Square } from "lucide-react";
import { PianoKeyboard } from "../components/PianoKeyboard";
import { playChordLong, samplerReady, startAudio } from "../audio/pianoSampler";
import { chinese } from "../locale";
import "./chords.css";

const tr = (zh: string, en: string) => (chinese ? zh : en);

/** 12 个大调（五度圈顺序，方便练转调） */
const MAJOR_KEYS = ["C", "G", "D", "A", "E", "B", "F#", "Db", "Ab", "Eb", "Bb", "F"];

type ProgressionDef = {
  id: string;
  name: string;
  degrees: string; // 级数写法，如 1645
  romans: string[]; // 罗马数字，交给 tonal 算具体和弦
  hint: string;
};

const PROGRESSIONS: ProgressionDef[] = [
  { id: "1645", name: "1645 进行", degrees: "1 6 4 5", romans: ["I", "vi", "IV", "V"], hint: "流行歌最常见，周杰伦很多歌的骨架" },
  { id: "canon", name: "卡农进行", degrees: "1 5 6 3 4 1 4 5", romans: ["I", "V", "vi", "iii", "IV", "I", "IV", "V"], hint: "卡农变体，抒情歌万能套路" },
  { id: "oudou", name: "王道进行", degrees: "4 5 3 6", romans: ["IV", "V", "iii", "vi"], hint: "日系流行标志性进行，4536" },
  { id: "4536251", name: "王道完整版", degrees: "4 5 3 6 2 5 1", romans: ["IV", "V", "iii", "vi", "ii", "V", "I"], hint: "4536251，一整句唱完回主和弦" },
  { id: "komuro", name: "小室进行", degrees: "6 4 5 1", romans: ["vi", "IV", "V", "I"], hint: "小室哲哉标志，6451 循环感强" },
  { id: "6251", name: "6251 进行", degrees: "6 2 5 1", romans: ["vi", "ii", "V", "I"], hint: "爵士味的 ii–V–I，前面加个 vi" },
  { id: "1451", name: "1451 进行", degrees: "1 4 5 1", romans: ["I", "IV", "V", "I"], hint: "最基础的功能进行，先练这个" },
  { id: "15634145", name: "万能进行", degrees: "1 5 6 3 4 1 4 5", romans: ["I", "V", "vi", "iii", "IV", "I", "IV", "V"], hint: "和卡农同源，华语流行常用" },
];

type Variant = "triad" | "seventh" | "sus2" | "sus4" | "add9";
const VARIANTS: Array<{ id: Variant; label: string }> = [
  { id: "triad", label: "三和弦" },
  { id: "seventh", label: "七和弦" },
  { id: "sus2", label: "sus2" },
  { id: "sus4", label: "sus4" },
  { id: "add9", label: "add9" },
];

type ChordInfo = {
  roman: string;
  degree: number; // 1-7
  symbol: string;
  notes: string[];
  midis: number[];
};

/** 用 tonal 按调和级数算出一个和弦（名称、组成音、MIDI 排列） */
function buildChord(tonic: string, roman: string, variant: Variant): ChordInfo {
  const key = Key.majorKey(tonic);
  const degree = ["I", "II", "III", "IV", "V", "VI", "VII"].indexOf(roman.toUpperCase()) + 1;
  const root = key.scale[degree - 1];
  let symbol: string;
  if (variant === "seventh") symbol = key.chords[degree - 1];
  else if (variant === "triad") symbol = key.triads[degree - 1];
  else symbol = Chord.getChord(variant, root).symbol;
  const notes = Chord.get(symbol).notes;
  // 根音放在中央 C 附近，组成音向上排列，再加一个低八度根音做低音
  let rootMidi = Note.midi(`${root}4`) ?? 60;
  if (rootMidi > 65) rootMidi -= 12;
  const midis: number[] = [];
  let prev = rootMidi - 1;
  for (const note of notes) {
    let midi = Note.midi(`${note}4`) ?? 60;
    while (midi <= prev) midi += 12;
    while (midi - 12 > prev && midi - 12 >= rootMidi) midi -= 12;
    midis.push(midi);
    prev = midi;
  }
  return { roman, degree, symbol, notes, midis: [rootMidi - 12, ...midis] };
}

export function ChordsScreen() {
  const [tonic, setTonic] = useState("C");
  const [progId, setProgId] = useState("1645");
  const [variants, setVariants] = useState<Record<string, Variant>>({});
  const [selected, setSelected] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [bpm, setBpm] = useState(72);
  const [beatsPerChord, setBeatsPerChord] = useState(4);
  const [loop, setLoop] = useState(true);
  const [arpeggio, setArpeggio] = useState(false);
  const timerRef = useRef<number | null>(null);
  const stateRef = useRef({ playing, bpm, beatsPerChord, loop, arpeggio });
  stateRef.current = { playing, bpm, beatsPerChord, loop, arpeggio };

  const prog = PROGRESSIONS.find((p) => p.id === progId) ?? PROGRESSIONS[0];
  const chords = useMemo(
    () => prog.romans.map((roman, i) => buildChord(tonic, roman, variants[`${progId}:${i}`] ?? "triad")),
    [tonic, prog, progId, variants],
  );
  const chordsRef = useRef(chords);
  chordsRef.current = chords;
  const current = chords[Math.min(selected, chords.length - 1)];

  const stop = () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = null;
    setPlaying(false);
  };

  useEffect(() => stop, []);
  useEffect(() => {
    setSelected(0);
  }, [progId, tonic]);

  const playOne = async (index: number, seconds: number) => {
    await startAudio();
    // 采样音源从 CDN 加载，第一次可能还没就绪，等它加载好再出声
    for (let i = 0; i < 40 && !samplerReady(); i++) {
      await new Promise((r) => setTimeout(r, 150));
    }
    const chord = chordsRef.current[index];
    if (!chord) return;
    if (stateRef.current.arpeggio) {
      const step = seconds / chord.midis.length;
      chord.midis.forEach((midi, i) => {
        window.setTimeout(() => playChordLong([midi], Math.max(0.4, seconds - i * step)), i * step * 1000);
      });
    } else {
      playChordLong(chord.midis, seconds);
    }
  };

  const playFrom = (index: number) => {
    const { bpm: curBpm, beatsPerChord: beats, loop: shouldLoop } = stateRef.current;
    const seconds = (60 / curBpm) * beats;
    setSelected(index);
    void playOne(index, seconds);
    timerRef.current = window.setTimeout(() => {
      const next = index + 1;
      if (next < chordsRef.current.length) playFrom(next);
      else if (shouldLoop) playFrom(0);
      else stop();
    }, seconds * 1000);
  };

  const togglePlay = () => {
    if (playing) {
      stop();
      return;
    }
    setPlaying(true);
    stateRef.current.playing = true;
    playFrom(selected >= chords.length ? 0 : selected);
  };

  const audition = (index: number) => {
    setSelected(index);
    if (!playing) void playOne(index, (60 / bpm) * beatsPerChord);
  };

  return (
    <section className="chords-room">
      <h1>{tr("和弦进行练习", "Chord Progressions")}</h1>
      <p className="chords-lead">
        {tr(
          "选一个调和一条经典进行，听声音、看键盘上的和弦音，跟着弹。换调就是转调练习，级数不变、和弦跟着变。",
          "Pick a key and a classic progression, listen and follow the highlighted keys.",
        )}
      </p>

      <h2>{tr("调", "Key")}</h2>
      <div className="choices chords-keys" role="group" aria-label={tr("选择调", "Choose key")}>
        {MAJOR_KEYS.map((key) => (
          <button key={key} aria-pressed={tonic === key} onClick={() => setTonic(key)}>
            {key} {tr("大调", "major")}
          </button>
        ))}
      </div>

      <h2>{tr("经典进行", "Progressions")}</h2>
      <div className="chords-prog-grid">
        {PROGRESSIONS.map((p) => (
          <button
            key={p.id}
            className="chords-prog"
            aria-pressed={progId === p.id}
            onClick={() => setProgId(p.id)}
          >
            <strong>{p.name}</strong>
            <span className="chords-prog-degrees">{p.degrees}</span>
            <small>{p.hint}</small>
          </button>
        ))}
      </div>

      <div className="chords-controls">
        <button className="chords-play" onClick={togglePlay}>
          {playing ? <Square size={18} /> : <Play size={18} fill="currentColor" />}
          {playing ? tr("停止", "Stop") : tr("播放进行", "Play")}
        </button>
        <label>
          {tr("速度", "Tempo")} {bpm} BPM
          <input type="range" min={40} max={160} value={bpm} onChange={(e) => setBpm(+e.target.value)} />
        </label>
        <label>
          {tr("每和弦拍数", "Beats per chord")}
          <select value={beatsPerChord} onChange={(e) => setBeatsPerChord(+e.target.value)}>
            <option value={2}>2 {tr("拍", "beats")}</option>
            <option value={4}>4 {tr("拍", "beats")}</option>
          </select>
        </label>
        <button aria-pressed={loop} onClick={() => setLoop(!loop)}>
          <Repeat size={16} /> {tr("循环", "Loop")}
        </button>
        <button aria-pressed={arpeggio} onClick={() => setArpeggio(!arpeggio)}>
          {tr("分解和弦", "Arpeggio")}
        </button>
      </div>

      <div className="chords-cards">
        {chords.map((chord, i) => {
          const variantKey = `${progId}:${i}`;
          const variant = variants[variantKey] ?? "triad";
          return (
            <article key={i} className={`chords-card${i === selected ? " active" : ""}`}>
              <button className="chords-card-main" onClick={() => audition(i)}>
                <span className="chords-roman">
                  {chord.roman} · {tr("级", "degree")} {chord.degree}
                </span>
                <strong>{chord.symbol}</strong>
                <span className="chords-notes">{chord.notes.join(" – ")}</span>
              </button>
              <div className="chords-variants" role="group" aria-label={`${chord.symbol} ${tr("换一种和弦试听", "variants")}`}>
                {VARIANTS.map((v) => (
                  <button
                    key={v.id}
                    aria-pressed={variant === v.id}
                    onClick={() => {
                      setVariants((prev) => ({ ...prev, [variantKey]: v.id }));
                      setSelected(i);
                      window.setTimeout(() => void playOne(i, (60 / bpm) * beatsPerChord), 0);
                    }}
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            </article>
          );
        })}
      </div>

      <div className="chords-keyboard">
        <PianoKeyboard nextNoteNumbers={current?.midis ?? []} nextNoteHand="together" noteLabels="letters" />
        <p>
          {current
            ? `${tr("当前和弦", "Current chord")}：${current.symbol}（${current.roman} ${tr("级", "")}）· ${current.notes.join(" – ")}`
            : ""}
        </p>
      </div>

      <p className="chords-foot">
        {tr("和弦计算由开源乐理库", "Chord math by the open-source theory library")}{" "}
        <a href="https://github.com/tonaljs/tonal" target="_blank" rel="noreferrer">
          tonaljs/tonal
        </a>{" "}
        {tr("提供（MIT 协议）。", "(MIT).")}
      </p>
    </section>
  );
}
