import { useEffect, useState, type ReactNode } from "react";
import {
  House,
  GraduationCap,
  Music,
  Crown,
  ChartNoAxesColumn,
  Heart,
  Piano,
  Settings,
  PanelLeft,
  Play,
  Target,
  Music2,
  ChevronRight,
  CalendarDays,
  Trophy,
  Maximize,
  Minimize,
  LayoutGrid,
  List,
  ListMusic,
  LibraryBig,
  Moon,
  Sun,
  Monitor,
} from "lucide-react";
import type { GeneratedCatalog } from "@pianio/content-schema";
import { chinese, switchLanguage } from "./locale";
import {
  getCompletedCount,
  getPracticeStreak,
  getBestStars,
  isExerciseComplete,
} from "./progress";
import { readLibrary, type Entry } from "./jay/store";
import songs from "./jay/songs.json";
import type { MidiAccessLike } from "@pianio/midi-web";

const tr = (zh: string, en: string) => (chinese ? zh : en);
const links = [
  ["home", "首页", "Home", House],
  ["courses", "课程学习", "Courses", GraduationCap],
  ["library", "曲库", "Library", Music],
  ["jay", "周杰伦曲库", "Jay Chou", Crown],
  ["chords", "和弦进行", "Chords", ListMusic],
  ["progress", "练习记录", "Progress", ChartNoAxesColumn],
  ["favorites", "我的收藏", "Favorites", Heart],
  ["diagnostics", "MIDI 连接", "MIDI", Piano],
  ["settings", "设置", "Settings", Settings],
] as const;
const url = (page: string) => (page === "home" ? "#/" : "#/" + page);
export function Cover({ index }: { index: number }) {
  return <span aria-hidden className={"art art-" + (index % 4)} />;
}

let midiAccess: MidiAccessLike | null = null;
export function observeMidi(access: MidiAccessLike) {
  midiAccess = access;
  window.dispatchEvent(new Event("aoao-midi"));
}

export function Studio({
  screen,
  children,
}: {
  screen: string;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(false);
  const [immersive, setImmersive] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [device, setDevice] = useState("");
  const [theme, setTheme] = useState(
    () =>
      localStorage.getItem("aoao-theme") ||
      (localStorage.getItem("pianio:dark") === "1" ? "dark" : "system"),
  );
  const active = ["catalog", "course", "exercise"].includes(screen)
    ? "courses"
    : screen;
  useEffect(() => {
    const media = matchMedia("(prefers-color-scheme:dark)");
    const apply = () =>
      document.documentElement.setAttribute(
        "data-theme",
        theme === "system" ? (media.matches ? "dark" : "light") : theme,
      );
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme]);
  useEffect(() => {
    let current: MidiAccessLike | null = null;
    const sync = () => {
      if (current !== midiAccess) {
        current?.removeEventListener("statechange", sync);
        current = midiAccess;
        current?.addEventListener("statechange", sync);
      }
      const port =
        current &&
        Array.from(current.inputs.values()).find(
          (input) => input.state === "connected",
        );
      setDevice(port ? port.name || "MIDI" : "");
    };
    sync();
    window.addEventListener("aoao-midi", sync);
    return () => {
      current?.removeEventListener("statechange", sync);
      window.removeEventListener("aoao-midi", sync);
    };
  }, []);
  useEffect(() => {
    const close = () => {
      setDrawer(false);
      setImmersive(false);
      setCollapsed(false);
      if (document.fullscreenElement) void document.exitFullscreen();
      window.scrollTo(0, 0);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawer(false);
        setImmersive(false);
      }
    };
    window.addEventListener("hashchange", close);
    window.addEventListener("keydown", escape);
    return () => {
      window.removeEventListener("hashchange", close);
      window.removeEventListener("keydown", escape);
    };
  }, []);
  useEffect(() => {
    const sync = () => {
      if (!document.fullscreenElement) setImmersive(false);
    };
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  function toggleFocus() {
    if (immersive && document.fullscreenElement) void document.exitFullscreen();
    if (!immersive && document.fullscreenEnabled)
      void document.documentElement.requestFullscreen().catch(() => {});
    setImmersive(!immersive);
    window.scrollTo(0, 0);
  }
  const settings = (
    <section className="preferences">
      <h1>{tr("设置", "Settings")}</h1>
      <h2>{tr("外观", "Appearance")}</h2>
      <div className="choices">
        {(
          [
            ["system", "跟随系统", "System", Monitor],
            ["light", "浅色", "Light", Sun],
            ["dark", "深色", "Dark", Moon],
          ] as const
        ).map(([id, zh, en, Icon]) => (
          <button
            key={id}
            aria-pressed={theme === id}
            onClick={() => {
              localStorage.setItem("aoao-theme", id);
              setTheme(id);
            }}
          >
            <Icon size={18} />
            {tr(zh, en)}
          </button>
        ))}
      </div>
      <h2>{tr("语言", "Language")}</h2>
      <button onClick={switchLanguage}>{tr("English", "简体中文")}</button>
      <h2>MIDI</h2>
      <a href="#/diagnostics">
        {device || tr("查看连接诊断", "Connection diagnostics")}
      </a>
      <h2>{tr("开源许可", "License")}</h2>
      <a href="https://github.com/ismaelponce/pianio/blob/main/LICENSE">
        Pianio · Ismael Ponce · MIT / CC0
      </a>
    </section>
  );
  return (
    <div
      className={[
        "studio",
        collapsed ? "compact" : "",
        immersive ? "focus-mode" : "",
        drawer ? "drawer" : "",
      ].join(" ")}
    >
      {drawer && (
        <button
          aria-label="关闭菜单"
          className="veil"
          onClick={() => setDrawer(false)}
        />
      )}
      <aside className="rail">
        <a className="wordmark" href="#/" onClick={() => setDrawer(false)}>
          <img src="./aoao.png" alt="" />
          AOAO Piano
        </a>
        <nav>
          {links.map(([id, zh, en, Icon]) => (
            <a
              key={id}
              aria-current={id === active ? "page" : undefined}
              href={url(id)}
              onClick={() => setDrawer(false)}
            >
              <Icon size={22} strokeWidth={1.85} />
              {tr(zh, en)}
              {id === "diagnostics" && (
                <i
                  className={device ? "connected" : ""}
                  aria-label={device || tr("未检测到设备", "No device")}
                  title={device || tr("未检测到设备", "No device")}
                />
              )}
            </a>
          ))}
        </nav>
        <button className="rail-language" onClick={switchLanguage}>
          {tr("English", "简体中文")}
        </button>
      </aside>
      <main id="main-content" className={"workspace page-" + screen}>
        <div className="stage-tools">
          <button
            aria-label={tr("切换侧栏", "Toggle sidebar")}
            onClick={() =>
              matchMedia("(max-width: 900px)").matches
                ? setDrawer(!drawer)
                : setCollapsed(!collapsed)
            }
          >
            <PanelLeft size={20} />
          </button>
          <strong>AOAO Piano</strong>
          <button className="expand-stage" onClick={toggleFocus}>
            {immersive ? <Minimize size={18} /> : <Maximize size={18} />}
            {immersive ? tr("退出沉浸", "Exit") : tr("沉浸练习", "Focus")}
          </button>
        </div>
        {screen === "settings" ? settings : children}
      </main>
    </div>
  );
}

function readList(key: string): string[] {
  try {
    const data = JSON.parse(localStorage.getItem(key) || "[]");
    return Array.isArray(data) ? data.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
export function rememberPractice(href: string) {
  const now = Date.now();
  localStorage.setItem(
    "aoao-recent",
    JSON.stringify(
      [
        now + "|" + href,
        ...readList("aoao-recent").filter((v) => !v.endsWith("|" + href)),
      ].slice(0, 12),
    ),
  );
}
function songItems(catalog: GeneratedCatalog) {
  return catalog.courses.flatMap((c) =>
    c.exercises.map((e) => ({
      c,
      e,
      href: "#/courses/" + c.id + "/exercises/" + e.slug,
    })),
  );
}

export function Dashboard({
  catalog,
  resume,
}: {
  catalog: GeneratedCatalog;
  resume: { href: string; label: string; courseTitle: string };
}) {
  const [entries, setEntries] = useState<Entry[] | null>(null);
  useEffect(() => {
    readLibrary()
      .then(setEntries)
      .catch(() => setEntries(null));
  }, []);
  const all = songItems(catalog);
  const total = all.length;
  const counts = catalog.courses.map((c) => getCompletedCount(c.id));
  const done = counts.reduce((sum, n) => sum + n, 0);
  const percent = Math.round((100 * done) / total);
  const complete = catalog.courses.filter(
    (c, i) => counts[i] === c.exerciseCount,
  ).length;
  const songCount = all.filter((x) => x.c.id.startsWith("songs-")).length;
  const recent = readList("aoao-recent")
    .flatMap((v) => {
      const [time, href] = v.split("|");
      const found = all.find((x) => x.href === href);
      return found ? [{ time: +time, href, title: found.e.title }] : [];
    })
    .concat(
      (entries ?? [])
        .filter((x) => x.recent)
        .map((x) => ({
          time: x.recent!,
          title: x.id.split("/")[0],
          href: "#/jay/" + encodeURIComponent(x.id.split("/")[0]),
        })),
    )
    .sort((a, b) => b.time - a.time);
  const last = all.find((x) => x.href === recent[0]?.href);
  if (last && !isExerciseComplete(last.c.id, last.e.slug))
    resume = {
      href: last.href,
      label: last.e.title,
      courseTitle: last.c.title,
    };
  const current = all.find((x) => x.href === resume.href);
  const progress = current
    ? Math.round(
        (100 * getCompletedCount(current.c.id)) / current.c.exerciseCount,
      )
    : 0;
  const technique = all.find(
    (x) =>
      x.c.id === "technique-level-1a" && !isExerciseComplete(x.c.id, x.e.slug),
  );
  const tune = all.find(
    (x) => x.c.id === "songs-beginner" && !isExerciseComplete(x.c.id, x.e.slug),
  );
  return (
    <div className="dashboard">
      <section className="welcome">
        <h1>
          {tr("欢迎来到", "Welcome to")}
          <br />
          <b>AOAO Piano</b>
        </h1>
        <p>
          {tr("从零开始，快乐学钢琴", "Learn piano, one note at a time")}{" "}
          <Music size={17} />
        </p>
        <a href={resume.href}>
          <Play size={18} fill="currentColor" />
          {tr("继续学习", "Continue")}
        </a>
      </section>
      <h2>{tr("今日练习", "Today’s practice")}</h2>
      <div className="tasks">
        <a href={technique?.href || "#/courses"}>
          <i>
            <Target />
          </i>
          <span>
            {tr("基础练习", "Technique")}
            <small>{tr("指法与手型", "Fingering")}</small>
          </span>
          <ChevronRight />
        </a>
        <a href={tune?.href || "#/library"}>
          <i>
            <Music2 />
          </i>
          <span>
            {tr("乐曲练习", "Songs")}
            <small>{tr("入门曲目", "Beginner pieces")}</small>
          </span>
          <ChevronRight />
        </a>
        <a href="#/diagnostics">
          <i>
            <Piano />
          </i>
          <span>
            {tr("琴键检测", "Key check")}
            <small>{tr("查看琴键信号", "MIDI monitor")}</small>
          </span>
          <ChevronRight />
        </a>
      </div>
      <div className="pair">
        <section>
          <h2>{tr("继续学习", "Continue")}</h2>
          <a className="feature" href={resume.href}>
            <Cover index={0} />
            <span>
              {resume.label}
              <small>{resume.courseTitle}</small>
              <progress max="100" value={progress} />
              <small>{progress}%</small>
            </span>
            <Play />
          </a>
        </section>
        <section>
          <h2>
            <a href="#/library">
              {tr("我的曲库", "My music")} <ChevronRight size={18} />
            </a>
          </h2>
          <a className="feature" href="#/jay">
            <Cover index={1} />
            <span>
              {tr("周杰伦经典情歌", "Jay Chou ballads")}
              <small>
                {songs.length} {tr("首", "songs")}
                {entries && (
                  <>
                    {" "}
                    ·{" "}
                    {
                      new Set(
                        entries
                          .filter((x) => x.score)
                          .map((x) => x.id.split("/")[0]),
                      ).size
                    }{" "}
                    {tr("首已导入", "imported")}
                  </>
                )}
              </small>
            </span>
            <ChevronRight />
          </a>
        </section>
      </div>
      <h2>{tr("学习进度", "Progress")}</h2>
      <a href="#/progress" className="stats">
        <div>
          <i
            style={{
              background:
                "conic-gradient(var(--accent) " + percent + "%,var(--line) 0)",
            }}
          />
          <span>
            {percent}%<small>{tr("整体进度", "Overall")}</small>
          </span>
        </div>
        <div>
          <CalendarDays />
          <span>
            {getPracticeStreak()} {tr("天", "days")}
            <small>{tr("连续练习", "Streak")}</small>
          </span>
        </div>
        <div>
          <Music />
          <span>
            {done} / {total}
            <small>{tr("已完成练习", "Exercises")}</small>
          </span>
        </div>
        <div>
          <Trophy />
          <span>
            {complete} {tr("门", "")}
            <small>{tr("已完成课程", "Courses")}</small>
          </span>
        </div>
      </a>
      <h2>{tr("最近练习", "Recent practice")}</h2>
      {recent.length ? (
        recent.slice(0, 4).map((item, i) => (
          <a className="recent-row" key={item.href + i} href={item.href}>
            <Music2 size={18} />
            {item.title}
            <small>{new Date(item.time).toLocaleDateString()}</small>
          </a>
        ))
      ) : (
        <a className="recent-row" href="#/library">
          <LibraryBig size={20} />
          {tr("从曲库挑选第一首乐曲", "Choose your first piece")}
          <small>
            {songCount} {tr("首", "pieces")}
          </small>
        </a>
      )}
    </div>
  );
}

export function SongLibrary({
  catalog,
  favorites = false,
}: {
  catalog: GeneratedCatalog;
  favorites?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [level, setLevel] = useState("");
  const [list, setList] = useState(false);
  const [saved, setSaved] = useState(() => readList("aoao-saved"));
  const rows = songItems(catalog).filter(
    ({ c, e, href }) =>
      c.id.startsWith("songs-") &&
      (!favorites || saved.includes(href)) &&
      (!level || String(c.level) === level) &&
      [e.title, c.title, e.license.attribution]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  return (
    <section className="music-room">
      <h1>{favorites ? tr("我的收藏", "Favorites") : tr("曲库", "Library")}</h1>
      <div className="choices">
        <input
          type="search"
          placeholder={tr("搜索曲名、分类或来源", "Search music")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select
          aria-label="难度"
          value={level}
          onChange={(e) => setLevel(e.target.value)}
        >
          <option value="">{tr("全部难度", "All levels")}</option>
          {[
            ...new Set(
              catalog.courses
                .filter((c) => c.id.startsWith("songs-"))
                .map((c) => c.level),
            ),
          ]
            .sort()
            .map((n) => (
              <option value={n} key={n}>
                {tr("级别", "Level")} {n}
              </option>
            ))}
        </select>
        <button
          onClick={() => setList(!list)}
          aria-label={tr("切换显示方式", "Change view")}
        >
          {list ? <LayoutGrid /> : <List />}
        </button>
        <a href="#/jay">
          <Crown size={18} />
          {tr("周杰伦曲库", "Jay Chou")}
        </a>
      </div>
      <div className={list ? "albums rows" : "albums"}>
        {rows.map(({ c, e, href }) => {
          const selected = saved.includes(href);
          const stars = getBestStars(c.id, e.slug);
          return (
            <article key={href}>
              <a href={href}>
                <Cover
                  index={e.id
                    .split("")
                    .reduce((n, c) => n + c.charCodeAt(0), 0)}
                />
                <span>
                  {e.title}
                  <small>{e.license.attribution.split(", arr.")[0]}</small>
                  <small>
                    {c.title} · {tr("级别", "Level")} {c.level}
                  </small>
                  <small>
                    {stars
                      ? tr("最佳星级", "Best") + " " + stars + "/3"
                      : isExerciseComplete(c.id, e.slug)
                        ? tr("已完成", "Done")
                        : tr("未完成", "Incomplete")}
                  </small>
                </span>
              </a>
              <button
                aria-label={tr("收藏", "Save") + e.title}
                aria-pressed={selected}
                onClick={() => {
                  const next = selected
                    ? saved.filter((x) => x !== href)
                    : saved.concat(href);
                  setSaved(next);
                  localStorage.setItem("aoao-saved", JSON.stringify(next));
                }}
              >
                <Heart size={19} fill={selected ? "currentColor" : "none"} />
              </button>
            </article>
          );
        })}
      </div>
      {!rows.length && <p>{tr("暂无匹配的乐曲", "No matching pieces")}</p>}
    </section>
  );
}
