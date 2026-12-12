import {Cover} from "../Studio";
import {Heart, List, LayoutGrid} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { ExercisePracticePanel } from "../components/ExercisePracticePanel";
import { importScore, practiceXml, targets, type Score } from "./import";
import { backup, readLibrary, restore, save, type Entry } from "./store";
import songs from "./songs.json";
import "./library.css";

const levels = ["零基础右手版", "简易双手版", "完整演奏版", "本地 MIDI"];
const hands = ["双手", "右手", "左手"];
const sections = ["全曲", "前奏", "主歌", "副歌", "自定义"];
const validIds = () =>
  new Set(
    songs.flatMap((song) => [
      song.title,
      ...levels.map((level) => song.title + "/" + level),
    ]),
  );

function Upload({
  label,
  accept,
  load,
}: {
  label: string;
  accept: string;
  load: (file: File) => void;
}) {
  return (
    <label className="jay-upload">
      {label}
      <input
        type="file"
        accept={accept}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) load(file);
        }}
      />
    </label>
  );
}

function Trainer({
  entry,
  score,
  update,
}: {
  entry: Entry;
  score: Score;
  update: (changes: Partial<Entry>) => void;
}) {
  const [hand, setHand] = useState(entry.id.endsWith(levels[0]) ? 1 : 0);
  const [split, setSplit] = useState(score.xml ? 0 : 60);
  const [section, setSection] = useState("全曲");
  const span = (score.meter[0] * 4) / score.meter[1];
  const bars = Math.ceil(
    score.notes.reduce((end, n) => Math.max(end, n.start + n.length), 0) / span,
  );
  const [a, b] = entry.sections?.[section] ?? [1, bars];
  const [start, setStart] = useState(1);
  const [end, setEnd] = useState(bars);
  const active = section === "全曲" || !!entry.sections?.[section];
  const playback = useMemo(() => {
    const filtered = score.notes
      .map((note) => ({
        ...note,
        hand: split
          ? note.pitch < split
            ? ("left" as const)
            : ("right" as const)
          : note.hand,
      }))
      .filter(
        (n) =>
          (!hand || n.hand === (hand === 1 ? "right" : "left")) &&
          n.start >= (a - 1) * span &&
          n.start < b * span,
      );
    return filtered
      .map((n) => ({
        ...n,
        start: n.start - (a - 1) * span,
        length: Math.min(n.length, b * span - n.start),
      }))
      .sort((x, y) => x.start - y.start);
  }, [score, split, hand, a, b, span]);
  const events = useMemo(() => targets(playback), [playback]);
  const xml = useMemo(
    () =>
      !hand && section === "全曲" && score.xml
        ? score.xml
        : practiceXml(events, score.meter),
    [hand, section, events, score],
  );
  const key = [entry.id, hand, split, section, a, b].join("-");
  return (
    <>
      <div className="jay-controls">
        {hands.map((name, i) => (
          <button
            key={name}
            aria-pressed={hand === i}
            onClick={() => setHand(i)}
          >
            {name}
          </button>
        ))}
        <select
          aria-label="分手方式"
          value={split}
          onChange={(e) => setSplit(Number(e.target.value))}
        >
          {score.xml && <option value={0}>按原谱谱表</option>}
          {[21, 48, 55, 60, 65, 72, 109].map((pitch, i) => (
            <option key={pitch} value={pitch}>
              {
                [
                  "全归右手",
                  "C3 以下左手",
                  "G3 以下左手",
                  "中央 C 以下左手",
                  "F4 以下左手",
                  "C5 以下左手",
                  "全归左手",
                ][i]
              }
            </option>
          ))}
        </select>
        <select
          aria-label="练习段落"
          value={section}
          onChange={(e) => {
            const name = e.target.value;
            setSection(name);
            const range = entry.sections?.[name] ?? [1, bars];
            setStart(range[0]);
            setEnd(range[1]);
          }}
        >
          {sections.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
        {section !== "全曲" && (
          <>
            <input
              aria-label="起始小节"
              type="number"
              min={1}
              max={bars}
              value={start || ""}
              onChange={(e) => setStart(+e.target.value)}
            />
            至
            <input
              aria-label="终止小节"
              type="number"
              min={1}
              max={bars}
              value={end || ""}
              onChange={(e) => setEnd(+e.target.value)}
            />
            <button
              disabled={
                !Number.isInteger(start) ||
                !Number.isInteger(end) ||
                start < 1 ||
                end < start ||
                end > bars
              }
              onClick={() =>
                update({
                  sections: { ...entry.sections, [section]: [start, end] },
                })
              }
            >
              保存并循环
            </button>
          </>
        )}
      </div>
      <p>
        {bars} 小节 · {score.bpm} 拍/分 ·{" "}
        {score.xml ? "按谱内指法提示" : "MIDI 按十六分音符量化，分手位置可调整"}{" "}
        ·{" "}
        {section === "全曲"
          ? "全曲"
          : active
            ? `循环原谱第 ${a}–${b} 小节`
            : "请设置此段的起止小节"}
      </p>
      {active &&
        (events.length ? (
          <div className="exercise-main">
            <ExercisePracticePanel
              key={key}
              courseId="personal-jay"
              exercise={{
                id: key,
                slug: key,
                goal: "",
                scorePath: "",
                timeSignature: score.meter,
                tempoBpm: score.bpm,
                expectedNotes: events,
              }}
              local={{
                xml,
                playback,
                targets: events,
                repeat: section !== "全曲",
                record: (percent) => {
                  const at = Date.now();
                  update({
                    recent: at,
                    history: [
                      { at, percent, hand: hands[hand], section },
                      ...(entry.history ?? []),
                    ].slice(0, 100),
                  });
                },
              }}
            />
          </div>
        ) : (
          <p>这一段没有所选手的音符，请调整分手方式或范围。</p>
        ))}
      <h3>演奏记录</h3>
      {entry.history?.slice(0, 5).map((h) => (
        <p key={h.at}>
          {new Date(h.at).toLocaleString()} · {h.hand} · {h.section} ·{" "}
          {h.percent}%
        </p>
      ))}
    </>
  );
}

export default function Library({favorites=false,initial=""}:{favorites?:boolean;initial?:string}) {
  const [grid,setGrid]=useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState("");
  const [query, setQuery] = useState("");
  const [year, setYear] = useState("");
  const [album, setAlbum] = useState("");
  const [level, setLevel] = useState("");
  const [view, setView] = useState(favorites ? "收藏":"全部");
  const [title, setTitle] = useState(initial);
  const [version, setVersion] = useState(levels[0]);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const selected = songs.find((song) => song.title === title);
  const find = (id: string): Entry =>
    entries.find((e) => e.id === id) ?? { id };
  const entry = find(title + "/" + version);
  const recent = (name: string) =>
    Math.max(...levels.map((l) => find(name + "/" + l).recent ?? 0));
  const fail = (err: unknown) =>
    setError(err instanceof Error ? err.message : "无法读写本地曲库");
  useEffect(() => {
    readLibrary()
      .then((data) => {
        setEntries(data);
        setReady(true);
      })
      .catch(fail);
  }, []);
  async function write(get: () => Promise<Entry[]>, after?: () => void) {
    setBusy(true);
    setError("");
    try {
      const changes = await get();
      await save(changes);
      setEntries(await readLibrary());
      after?.();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  }
  async function importMidis(files: File[]) {
    const messages: string[] = [];
    const occupied = new Set(entries.filter(e => e.score).map(e => e.id));
    const changes: Entry[] = [];
    setReport("");
    await write(async () => {
      for (const file of files) {
        const name = file.name.replace(/\.midi?$/i, "").normalize("NFC").trim();
        const song = songs.find(item => item.title === name);
        if (!song || !/\.midi?$/i.test(file.name)) {
          messages.push(file.name + "：请用曲库歌名命名 MIDI");
          continue;
        }
        const id = song.title + "/本地 MIDI";
        if (occupied.has(id)) {
          messages.push(file.name + "：已有版本，已跳过");
          continue;
        }
        try {
          changes.push({ id, score: await importScore(file) });
          occupied.add(id);
        } catch (err) {
          messages.push(file.name + "：" + (err instanceof Error ? err.message : "读取失败"));
        }
      }
      return changes;
    }, () => {
      setReport([`已导入 ${changes.length} 首`, ...messages].join("；"));
      if (changes.length) {
        setYear(""); setAlbum(""); setLevel(""); setQuery(""); setView("已导入");
      }
    });
  }
  const update = (changes: Partial<Entry>) =>
    write(async () => [{ ...entry, ...changes }]);
  const visible = songs.filter((song) => {
    const name = song.title;
    return (
      (!year || year === String(song.year)) &&
      (!album || album === song.album) &&
      [name, song.album, song.year, level || levels.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()) &&
      (view !== "收藏" || find(name).favorite) &&
      (view !== "最近练习" || recent(name)) &&
      (view !== "已导入" ||
        levels.some(
          (l) => (!level || level === l) && find(name + "/" + l).score,
        ))
    );
  });
  if (view === "最近练习")
    visible.sort((a, b) => recent(b.title) - recent(a.title));
  return (
    <section className="jay">
      {error && <p role="alert">{error}</p>}
      {!ready ? (
        <p>正在读取本机曲库…</p>
      ) : selected ? (
        <>
          <button
            onClick={() => {
              setPlaying(false);
              setTitle("");
              setError("");
            }}
          >
            ← 周杰伦经典情歌
          </button>
          <h1>{title}</h1>
          <p>
            {selected.year} · {selected.album}
          </p>
          <div className="jay-controls">
            {levels.map((l) => (
              <button
                key={l}
                aria-pressed={l === version}
                onClick={() => {
                  setVersion(l);
                  setPlaying(false);
                  setError("");
                }}
              >
                {l} · {find(title + "/" + l).score ? "已导入" : "待导入"}
              </button>
            ))}
          </div>
          {!playing && (
            <>
              <p>
                仅导入你有权使用的钢琴独奏谱。文件仅保存在此浏览器，请定期备份。
              </p>
              <div className="jay-controls">
                {entry.score && (
                  <button
                    onClick={() =>
                      write(
                        async () => [{ ...entry, recent: Date.now() }],
                        () => setPlaying(true),
                      )
                    }
                  >
                    开始练习
                  </button>
                )}
                {!busy && (
                  <Upload
                    label={entry.score ? "更换乐谱" : "导入乐谱"}
                    accept=".mid,.midi,.xml,.musicxml,.mxl"
                    load={(file) => {
                      if (
                        entry.score &&
                        !confirm("替换此版本的乐谱并清除旧段落和演奏记录？")
                      )
                        return;
                      void write(async () => [
                        { id: entry.id, score: await importScore(file) },
                      ]);
                    }}
                  />
                )}
              </div>
              <p>
                MIDI / MusicXML / MXL · 固定拍号 · 按首个速度演奏 ·
                反复段请先展开
              </p>
              <p>
                {selected.url && (
                  <a href={selected.url} target="_blank" rel="noreferrer">
                    查看候选资源页 ↗
                  </a>
                )}{" "}
                {selected.verification} · {selected.format} · 难度
                {selected.difficulty} · {selected.access}
              </p>
            </>
          )}
          {playing && entry.score && (
            <Trainer
              key={entry.id}
              score={entry.score}
              entry={entry}
              update={update}
            />
          )}
        </>
      ) : (
        <>
          <h1>周杰伦经典情歌</h1>
          {!favorites && <>
            <label className="jay-upload">
              批量导入本地 MIDI
              <input type="file" multiple accept=".mid,.midi" disabled={busy}
                onChange={event => {
                  const files = Array.from(event.currentTarget.files ?? []);
                  event.currentTarget.value = "";
                  if (files.length) void importMidis(files);
                }}
              />
            </label>
            <p>可一次选择多首，文件名须与曲库歌名一致。乐谱仅保存在此设备的浏览器中。</p>
            <p role="status">{busy ? "正在处理…" : report}</p>
          </>}
          <div className="jay-controls">
            <input
              type="search"
              placeholder="搜索歌名、年份、专辑或难度"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              aria-label="年份"
              value={year}
              onChange={(e) => setYear(e.target.value)}
            >
              <option value="">全部年份</option>
              {[...new Set(songs.map((s) => s.year))].map((y) => (
                <option key={y}>{y}</option>
              ))}
            </select>
            <select
              aria-label="专辑"
              value={album}
              onChange={(e) => setAlbum(e.target.value)}
            >
              <option value="">全部专辑</option>
              {[...new Set(songs.map((s) => s.album))].map((a) => (
                <option key={a}>{a}</option>
              ))}
            </select>
            <select
              aria-label="难度"
              value={level}
              onChange={(e) => setLevel(e.target.value)}
            >
              <option value="">全部难度</option>
              {levels.map((l) => (
                <option key={l}>{l}</option>
              ))}
            </select>
          </div>
          <div className="jay-controls">
            {["全部", "收藏", "最近练习", "已导入"].map((v) => (
              <button
                key={v}
                aria-pressed={view === v}
                onClick={() => setView(v)}
              >
                {v}
              </button>
            ))}
            <button aria-label="切换曲库视图" onClick={()=>setGrid(!grid)}>{grid?<List/>:<LayoutGrid/>}</button>
            <span>{visible.length} 首</span>
            <button onClick={() => backup(entries)}>备份曲库</button>
            {!busy && (
              <Upload
                label="恢复备份"
                accept=".json"
                load={(file) => {
                  if (confirm("合并本地备份，重名版本以备份为准？"))
                    void write(() => restore(file, validIds()));
                }}
              />
            )}
          </div>
          <div className={grid?"jay-list grid-mode":"jay-list list-mode"}>
            {visible.map((song) => {
              const name = song.title;
              const favorite = find(name).favorite;
              const versions = levels.filter((l) => find(name + "/" + l).score);
              const results=versions.filter(l=>!level||level===l).flatMap(l=>find(name+"/"+l).history??[]);
              return (
                <article key={name}>
                  <button
                    className="jay-song"
                    onClick={() => {
                      setTitle(name);
                      setError("");
                      setVersion(
                        level ||
                          versions.sort(
                            (a, b) =>
                              (find(name + "/" + b).recent ?? 0) -
                              (find(name + "/" + a).recent ?? 0),
                          )[0] ||
                          levels[0],
                      );
                    }}
                  >
                    <Cover index={songs.indexOf(song)}/>
                    <strong>{name}</strong>
                    <small>
                      周杰伦 · {song.year} · {song.album}
                    </small>
                    <small>
                      {level
                        ? level +
                          " · " +
                          (versions.includes(level) ? "已导入" : "待导入")
                        : versions.length
                          ? versions.length + " 个版本已导入"
                          : "待导入"}
                    </small>
                    <small>{results.length ? "最佳 "+Math.max(...results.map(h=>h.percent))+"%" : "暂无演奏记录"}</small>
                  </button>
                  <button
                    disabled={busy}
                    aria-label={"收藏" + name}
                    aria-pressed={!!favorite}
                    onClick={() =>
                      write(async () => [{ id: name, favorite: !favorite }])
                    }
                  >
                    <Heart size={20} fill={favorite?"currentColor":"none"}/>
                  </button>
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
