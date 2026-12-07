import { View, div, svg, image } from "gpui-kit";
import { v_flex, h_flex, ScrollHandle } from "gpui-base";
import { spaces, panes, run, openOverlay, closeOverlay, props, keys, theme, shared, layout, settings } from "herdr";
import ICONS from "./icons.js";

const ICONS_DIR = "mods/pierre-tree-files";
const TAB_HEIGHT = 35;
const bare = name => name.replace(/^__(.+)__$/, "$1").replace(/^[._-]/, "");
function lookup(table, key, dark) { return (dark ? undefined : ICONS.light[table][key]) ?? ICONS[table][key]; }

// Black or white text, whichever reads better on a program's background.
function inkOn(hex) {
  if (!hex || hex.length < 7) return null;
  const lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  const [r, g, b] = [1, 3, 5].map(i => lin(parseInt(hex.slice(i, i + 2), 16)));
  const light = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return (light + 0.05) / 0.05 >= 1.05 / (light + 0.05) ? "#000000" : "#ffffff";
}

function mix(background, foreground, weight) {
  if (!background || !foreground || background.length < 7 || foreground.length < 7) return null;
  return "#" + [1, 3, 5].map(i => {
    const base = parseInt(background.slice(i, i + 2), 16);
    const ink = parseInt(foreground.slice(i, i + 2), 16);
    return Math.round(base + (ink - base) * weight).toString(16).padStart(2, "0");
  }).join("");
}

function getFileIcon(path, dark = true) {
  if (!path) return `${ICONS_DIR}/icons/${ICONS.file}.svg`;
  const parts = path.toLowerCase().replace(/\\/g, "/").split("/"), name = parts[parts.length - 1];
  let id = lookup("fileNames", name, dark) ?? lookup("fileNames", bare(name), dark);
  for (let dot = name.indexOf("."); !id && dot !== -1; dot = name.indexOf(".", dot + 1)) {
    id = lookup("fileExtensions", name.slice(dot + 1), dark);
  }
  return `${ICONS_DIR}/icons/${id ?? ICONS.file}.svg`;
}

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class Tabs extends View {
  init() {
    if (props()?.editorTabMenu) return;
    this.pressed = null;
    this.scroll = ScrollHandle.new();
    this.panels = JSON.parse(localStorage.getItem("panels") ?? "{}");
  }

  renderEditorTabMenu(t) {
    const tg = props()?.target ?? {};
    const rows = [
      { id: "etm-new", label: "New tab", icon: "plus", cmd: "tab.new", args: { space: tg.space } },
      { id: "etm-close", label: "Close", icon: "x", cmd: "tab.close", args: { id: tg.id } },
    ];
    return v_flex()
      .id("editor-tab-menu")
      .w_full()
      .p(5)
      .bg(t.popover)
      .text_size(12.8)
      .children(rows.map((it) => {
        const value = it.args && Object.values(it.args)[0];
        const k = keys().find((b) => b.section === "global" && (b.action === it.cmd || b.action === `${it.cmd}:${value}`));
        return h_flex()
          .id(it.id)
          .h(30)
          .px(8)
          .gap(9)
          .rounded(7)
          .items_center()
          .cursor_pointer()
          .text_color(t.foreground)
          .hover((s) => s.bg(t.hover))
          .on_click(() => {
            closeOverlay(props()?.overlay);
            run(it.cmd, it.args);
          })
          .child(svg(`mods/workspace-chrome/${it.icon}.svg`).size(14).flex_none().text_color(t.muted))
          .child(div().flex_1().child(it.label))
          .when(Boolean(k?.keys), (el) => el.child(div().text_size(11).text_color(t.dim).child(k.keys)));
      }));
  }

  // The side panel is remembered per space: switching shows that space's choice
  // (closed if it never had one), and opening or closing it records it.
  syncPanel(space, panel, body, enabled) {
    if (!space || !panel || !body) return;
    const now = panel.hidden ? null : body?.active ?? null;
    if (space.id !== this.space) {
      const first = this.space === undefined;
      this.space = space.id; this.pending = null;
      if (!(first && !(space.id in this.panels))) {
        const stored = this.panels[space.id] ?? null, want = enabled.includes(stored) ? stored : null;
        if (want !== now) {
          this.pending = { want, until: Date.now() + 1000 };
          if (want) { run("layout.select", { stack: "panel-body", child: want }); run("layout.show", { id: "panel" }); }
          else run("layout.hide", { id: "panel" });
          return;
        }
      }
    }
    // Until the restore lands (or something else won), the old state isn't a choice.
    if (this.pending) {
      if (this.pending.want !== now && Date.now() < this.pending.until) return;
      this.pending = null;
    }
    if (this.panels[space.id] === now) return;
    this.panels[space.id] = now;
    localStorage.setItem("panels", JSON.stringify(this.panels));
  }

  render() {
    const t = theme();
    if (props()?.editorTabMenu) return this.renderEditorTabMenu(t);
    const dark = Boolean(settings()?.dark);
    const space = spaces().find(p => p.active);
    const shown = space?.tabs ?? [];
    const active = shown.findIndex(tab => tab.active);
    const selected = shown[active]?.id;
    if (selected !== this.selected || active !== this.selectedIndex) {
      this.selected = selected;
      this.selectedIndex = active;
      if (active >= 0) this.scroll.scroll_to_item(active);
    }
    const stop = (_e, cx) => cx.stop_propagation();
    const button = (id, label, action) => div().id(id).size(26).flex_none().flex().items_center().justify_center().rounded(6).text_color(t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
      .on_mouse_down("left", stop).on_click(action).child(label);
    const allPanes = panes() ?? [];
    const onSheet = allPanes.filter(p => p.tab === selected);
    const sheetColor = (onSheet.find(p => p.zoomed) ?? (onSheet.length === 1 ? onSheet[0] : null))?.program_background ?? null;
    const sheetInk = sheetColor && inkOn(sheetColor);
    const closeInk = sheetColor && sheetInk ? mix(sheetColor, sheetInk, 0.78) : null;
    const foot = side => svg(`mods/sheet-tabs/foot-${side}.svg`).size(9).absolute().bottom(0).text_color(sheetColor ?? t.background);
    const item = (c, i) => {
      const tabPanes = allPanes.filter(p => p.tab === c.id);
      const program = tabPanes.find(p => p.program?.agent)?.program ?? tabPanes.find(p => p.program)?.program;
      const isEditorTab = tabPanes.some(p => p.mod === "pierre-tree-files-editor" || p.mod === "editor") || (Boolean(c.name) && (c.name.includes(".") || c.name.startsWith(".")));
      const name = /^tb\d+$/.test(c.name) ? program?.name ?? "Terminal" : c.name;
      const fileIcon = isEditorTab && !program?.icon ? getFileIcon(c.name, dark) : null;
      const programSheet = c.active && sheetColor;
      const ink = c.active ? (sheetInk ?? t.foreground) : t.muted;
      const tab = h_flex().id(`tab-${c.id}`).h(TAB_HEIGHT).px(12).gap(7).rounded_t(9).items_center().flex_none().text_size(12.5)
        .when(c.active, el => el.bg(sheetColor ?? t.background).font_medium())
        .when(!programSheet, el => el.hover(s => s.bg(t.hover)))
        .text_color(ink)
        .on_mouse_down("left", (e, cx) => { cx.stop_propagation(); this.pressed = i; if (e.click_count === 2 && !isEditorTab) run("tab.rename", { id: c.id }); })
        .on_mouse_up("left", () => {
          const from = this.pressed; this.pressed = null;
          if (from !== null && from !== i) run("tab.move", { id: shown[from].id, index: space.tabs.findIndex(x => x.id === c.id) + 1 });
          else run("tab.select", { id: c.id });
        })
        .on_mouse_down("right", (_e, cx) => {
          cx.stop_propagation();
          if (isEditorTab) {
            openOverlay({ mod: "pierre-tree-files-tab", kind: "popup", width: 180, height: 74, props: { editorTabMenu: true, target: { id: c.id, space: space.id } } });
          } else {
            openOverlay({ mod: "menu", kind: "popup", width: 200, props: { tab: "tab", target: { id: c.id, space: space.id } } });
          }
        })
        .when(Boolean(program?.icon), el => el.child(div().flex_none().opacity(c.active ? 1 : 0.6)
          .child(program.tint ? svg(program.icon).size(14).text_color(ink) : image(program.icon).size(14))))
        .when(Boolean(fileIcon), el => el.child(div().flex_none().opacity(c.active ? 1 : 0.7).child(image(fileIcon).size(14).flex_none())))
        .child(div().max_w(170).truncate().child(c.zoomed ? `${name} Z` : name))
        .when(c.status === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
        .when(c.status === "blocked" || c.status === "done", el => el.child(div().size(6).rounded(3).bg(t[c.status])))
        .when(c.active, el => el.child(div().id(`close-${c.id}`).flex_none().text_color(closeInk ?? t.dim).hover(s => s.text_color(ink))
          .on_mouse_down("left", stop).on_click((_e, cx) => { cx.stop_propagation(); run("tab.close", { id: c.id }); }).child(svg("mods/pane/close.svg").size(12))));
      return h_flex().id(`tab-slot-${c.id}`).relative().h(TAB_HEIGHT).items_start().flex_none()
        .when(c.active, el => el.px(9))
        // A rename or status dot on this or an earlier tab can push the active one out.
        .when(i <= active, el => el.on_size_change((_size, cx) => { this.scroll.scroll_to_item(active); cx.notify(); }))
        .child(tab)
        .when(c.active, el => el.child(foot("left").left(0)))
        .when(c.active, el => el.child(foot("right").right(0)));
    };
    const root = layout();
    const panel = find(root, "panel"), body = find(root, "panel-body");
    const enabled = shared("workspace.panels") ?? ["files", "changes"];
    this.syncPanel(space, panel, body, enabled);
    return h_flex().size_full().min_w(0).px(10).gap(3).items_end().bg(t.chrome)
      .on_mouse_up("left", () => { this.pressed = null; })
      .on_scroll_wheel(e => { if (Math.abs(e.delta.y) >= 1) run(e.delta.y > 0 ? "tab.prev" : "tab.next"); })
      .child(h_flex().id("tab-scroll").flex_1().min_w(0).h_full().items_end().gap(0).overflow_x_scrollbar().track_scroll(this.scroll)
        .on_size_change((_size, cx) => { if (active >= 0) { this.scroll.scroll_to_item(active); cx.notify(); } })
        .children(shown.map(item)))
      .child(div().h(TAB_HEIGHT).flex_none().flex().items_center().child(button("tab-new", "+", () => openOverlay({ mod: "new-menu", kind: "popup", width: 250, height: 512 }))));
  }
}
