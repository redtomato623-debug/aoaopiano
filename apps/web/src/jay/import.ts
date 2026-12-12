import { Midi } from "@tonejs/midi";
import { unzipSync, strFromU8 } from "fflate";
import type { CatalogExpectedNote } from "@pianio/content-schema";

export type Hand = "left" | "right";
export type Tone = {
  pitch: number;
  start: number;
  length: number;
  hand: Hand;
  finger?: number;
};
export type Score = {
  notes: Tone[];
  meter: [number, number];
  bpm: number;
  xml?: string;
};
export type Target = CatalogExpectedNote & {
  fingers: Record<number, number>;
  hands: Record<number, Hand>;
};

function documentOf(xml: string) {
  if (/<!ENTITY|<image\b|<credit-image|xlink:href/i.test(xml))
    throw Error("请使用不含外部资源的独立乐谱");
  const doc = new DOMParser().parseFromString(xml, "application/xml");
  if (doc.querySelector("parsererror")) throw Error("无法读取 XML");
  return doc;
}

function unpack(bytes: Uint8Array) {
  let size = 0;
  const files = unzipSync(bytes, {
    filter: (entry) => {
      size += entry.originalSize;
      if (size > 16_000_000) throw Error("解压后的文件过大");
      return /\.(musicxml|xml)$/i.test(entry.name);
    },
  });
  const manifest = files["META-INF/container.xml"];
  const path =
    manifest &&
    documentOf(strFromU8(manifest))
      .querySelector("rootfile")
      ?.getAttribute("full-path");
  if (!path || !files[path]) throw Error("MXL 缺少主谱文件");
  return strFromU8(files[path]);
}

function readXml(xml: string): Score {
  const doc = documentOf(xml);
  const parts = Array.from(doc.querySelectorAll("score-partwise > part"));
  if (!parts.length || parts.length > 2)
    throw Error("请导入单声部或双谱表钢琴 MusicXML（partwise）");
  const meter: [number, number] = [
    Number(doc.querySelector("beats")?.textContent ?? 4),
    Number(doc.querySelector("beat-type")?.textContent ?? 4),
  ];
  const bpm = Number(
    doc.querySelector("sound[tempo]")?.getAttribute("tempo") ?? 80,
  );
  const notes: Tone[] = [];
  const bar = (meter[0] * 4) / meter[1];
  parts.forEach((part, index) => {
    let divisions = 1;
    const ties = new Map<string, Tone>();
    Array.from(part.children).forEach((measure, m) => {
      let beat = m * bar;
      let previous = beat;
      for (const element of measure.children) {
        const value = (tag: string) =>
          element.querySelector(tag)?.textContent?.trim();
        if (element.tagName === "attributes") {
          divisions = Number(value("divisions") ?? divisions);
          if (
            value("beats") &&
            (Number(value("beats")) !== meter[0] ||
              Number(value("beat-type")) !== meter[1])
          )
            throw Error("暂不支持变拍，请分段导入");
          continue;
        }
        const length = Number(value("duration")) / divisions;
        if (element.tagName === "backup") beat -= length;
        if (element.tagName === "forward") beat += length;
        if (element.tagName !== "note" || element.querySelector("grace"))
          continue;
        const chord = element.querySelector("chord");
        if (!chord) {
          previous = beat;
          beat += length;
        }
        if (element.querySelector("rest")) continue;
        const step = "CDEFGAB".indexOf(value("step") ?? "?");
        const pitch =
          12 * (Number(value("octave")) + 1) +
          [0, 2, 4, 5, 7, 9, 11][step] +
          Number(value("alter") ?? 0);
        const hand =
          index === 1 ||
          value("staff") === "2" ||
          (parts.length === 1 &&
            !value("staff") &&
            part.querySelector("clef sign")?.textContent === "F")
            ? "left"
            : "right";
        const finger = Number(value("fingering"));
        const key = [hand, pitch, value("voice")].join("/");
        const held = ties.get(key);
        const tone: Tone = { start: previous, pitch, hand, length };
        if (Number.isInteger(finger) && finger >= 1 && finger <= 5)
          tone.finger = finger;
        if (held && element.querySelector('tie[type="stop"]'))
          held.length += length;
        else notes.push(tone);
        if (element.querySelector('tie[type="start"]'))
          ties.set(key, held ?? tone);
        else ties.delete(key);
      }
    });
  });
  return { notes, meter, bpm, xml };
}

export function validate(score: Score) {
  const [num, den] = score.meter;
  if (
    !Number.isInteger(num) ||
    num < 1 ||
    num > 32 ||
    ![1, 2, 4, 8, 16].includes(den) ||
    !Number.isFinite(score.bpm) ||
    score.bpm < 10 ||
    score.bpm > 400 ||
    !score.notes.length ||
    score.notes.length > 30000 ||
    score.notes.some(
      (n) =>
        !Number.isInteger(n.pitch) ||
        n.pitch < 21 ||
        n.pitch > 108 ||
        !Number.isFinite(n.start) ||
        n.start < 0 ||
        !Number.isFinite(n.length) ||
        n.length <= 0 ||
        (n.start + n.length) / ((num * 4) / den) > 2000 ||
        !["left", "right"].includes(n.hand) ||
        (n.finger != null &&
          (!Number.isInteger(n.finger) || n.finger < 1 || n.finger > 5)),
    )
  ) {
    throw Error("请检查钢琴音域、音符、拍号或速度，最多支持 2000 小节");
  }
  if (score.xml != null) {
    if (
      typeof score.xml !== "string" ||
      !documentOf(score.xml).querySelector("score-partwise > part")
    )
      throw Error("乐谱格式无效");
  }
  return score;
}

export async function importScore(file: File): Promise<Score> {
  if (file.size > 8_000_000) throw Error("文件请小于 8 MB");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!/\.midi?$/i.test(file.name)) {
    return validate(
      readXml(/\.mxl$/i.test(file.name) ? unpack(bytes) : strFromU8(bytes)),
    );
  }
  const midi = new Midi(bytes);
  const tracks = midi.tracks.filter((t) => t.notes.length && t.channel !== 9);
  if ((tracks.length > 2 && tracks.some(track => track.instrument.number > 7)) || midi.header.timeSignatures.length > 1)
    throw Error("请使用固定拍号、钢琴 MIDI（多轨文件仅支持钢琴音色）");
  const meter = (midi.header.timeSignatures[0]?.timeSignature ?? [4, 4]) as [
    number,
    number,
  ];
  const notes = tracks.flatMap((track) =>
    track.notes.map((n) => ({
      pitch: n.midi,
      start: Math.round((n.ticks * 4) / midi.header.ppq) / 4,
      length: Math.max(
        0.25,
        Math.round((n.durationTicks * 4) / midi.header.ppq) / 4,
      ),
      hand: (n.midi < 60 ? "left" : "right") as Hand,
    })),
  );
  return validate({
    notes,
    meter,
    bpm: Math.round(midi.header.tempos[0]?.bpm ?? 80),
  });
}

export function targets(notes: Tone[]) {
  const grouped = new Map<number, Target>();
  for (const n of notes) {
    const time = Math.round(n.start * 10000) / 10000;
    const event: Target = grouped.get(time) ?? {
      noteNumber: n.pitch,
      hand: n.hand,
      startBeat: time,
      durationBeats: n.length,
      fingers: {},
      hands: {},
    };
    event.hands[n.pitch] = n.hand;
    if (n.finger) event.fingers[n.pitch] = n.finger;
    if (event.hand !== n.hand) event.hand = "together";
    event.durationBeats = Math.max(event.durationBeats, n.length);
    const pitches = Object.keys(event.hands).map(Number);
    if (pitches.length > 1) event.noteNumbers = pitches;
    grouped.set(time, event);
  }
  return [...grouped.values()].sort((a, b) => a.startBeat - b.startBeat);
}

// Produce a practice reduction for MIDI and filtered passages. Divisions are quarter-note units.
export function practiceXml(events: Target[], meter: [number, number]) {
  const span = (meter[0] * 4) / meter[1];
  const units = 480;
  const bars: string[] = [];
  let cursor = 0;
  const rest = (beats: number) =>
    beats > 0
      ? `<note><rest/><duration>${Math.round(beats * units)}</duration></note>`
      : "";
  const bass = events.every((e) => e.hand === "left");
  for (let m = 0; cursor < events.length; m++) {
    let position = m * span;
    let body = m
      ? ""
      : `<attributes><divisions>480</divisions><time><beats>${meter[0]}</beats><beat-type>${meter[1]}</beat-type></time><clef><sign>${bass ? "F" : "G"}</sign><line>${bass ? 4 : 2}</line></clef></attributes>`;
    const end = position + span;
    while (cursor < events.length && events[cursor].startBeat < end) {
      const event = events[cursor++];
      body += rest(event.startBeat - position);
      position = Math.min(
        end,
        events[cursor]?.startBeat ?? end,
        event.startBeat + event.durationBeats,
      );
      const duration = Math.max(
        1,
        Math.round((position - event.startBeat) * units),
      );
      (event.noteNumbers ?? [event.noteNumber]).forEach((pitch, index) => {
        const step = "CCDDEFFGGAAB"[pitch % 12];
        const alter = [1, 3, 6, 8, 10].includes(pitch % 12)
          ? "<alter>1</alter>"
          : "";
        body += `<note>${index ? "<chord/>" : ""}<pitch><step>${step}</step>${alter}<octave>${Math.floor(pitch / 12) - 1}</octave></pitch><duration>${duration}</duration></note>`;
      });
    }
    bars.push(
      `<measure number="${m + 1}">${body}${rest(end - position)}</measure>`,
    );
  }
  return `<score-partwise version="3.1"><part-list><score-part id="P1"><part-name>钢琴</part-name></score-part></part-list><part id="P1">${bars.join("")}</part></score-partwise>`;
}
