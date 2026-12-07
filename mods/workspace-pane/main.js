import { View, div, svg, image } from "gpui-kit";
import { h_flex } from "gpui-base";
import { panes, props, run, theme, home, shared, setShared } from "herdr";

function icon(p, size, color) {
  if (!p?.icon) return null;
  return p.tint ? svg(p.icon).size(size).flex_none().text_color(color) : image(p.icon).w(size).h(size).flex_none();
}

function folder(cwd) {
  if (!cwd) return "";
  const h = home();
  return cwd === h ? "~" : cwd.startsWith(h + "/") ? "~" + cwd.slice(h.length) : cwd;
}

function splitFilePath(raw) {
  if (!raw) return { name: null, dir: "" };
  const norm = String(raw).replace(/\\/g, "/");
  const idx = norm.lastIndexOf("/");
  if (idx < 0) return { name: norm, dir: "" };
  return { name: norm.slice(idx + 1), dir: raw.slice(0, idx) };
}

function programInk(theme, background) {
  const rgb = [1, 3, 5].map(i => parseInt(background.slice(i, i + 2), 16));
  const linear = channel => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  };
  const light = 0.2126 * linear(rgb[0]) + 0.7152 * linear(rgb[1]) + 0.0722 * linear(rgb[2]);
  const black = (light + 0.05) / 0.05;
  const white = 1.05 / (light + 0.05);
  const ink = black >= white ? 0 : 255;
  const mix = weight => "#" + rgb.map(channel =>
    Math.round(channel + (ink - channel) * weight).toString(16).padStart(2, "0")
  ).join("");
  const foreground = mix(1);
  return {
    ...theme, foreground, muted: foreground, dim: mix(0.78), hover: mix(0.12),
    accent: foreground, working: foreground, blocked: foreground, done: foreground,
  };
}

export default class Pane extends View {
  init() { this.hovered = false; }

  button(t, id, icon, command, args) {
    return div()
      .id(id)
      .p(3)
      .rounded(4)
      .text_color(t.dim)
      .hover((s) => s.bg(t.hover).text_color(t.foreground))
      .on_click((_e, cx) => {
        cx.stop_propagation();
        run(command, args);
      })
      .child(svg(`mods/pane/${icon}.svg`).size(14));
  }

  render() {
    const pane = props()?.pane;
    const all = panes();
    const p = all.find(p => p.pane === pane);
    if (!p) return div();
    const base = theme();
    const background = p.program_background;
    const t = background ? programInk(base, background) : base;

    const isEditor = p.mod === "pierre-tree-files-editor" || p.mod === "editor";
    const openFiles = isEditor ? (shared("pierre-tree-files.open_files") ?? {}) : null;
    const editorInfo = isEditor ? openFiles[pane] : null;
    const editorPath = editorInfo ? splitFilePath(editorInfo.rawFile || editorInfo.file) : null;

    // A program that sets no title leaves the terminal's address ("t16"): that isn't a name.
    const title = p.title && p.title !== p.terminal && !/^t\d+$/.test(p.title) ? p.title : null;
    const name = editorPath?.name
      || p.name
      || ((p.program?.agent || p.program?.shell) && p.program.name)
      || title
      || p.program?.name
      || (isEditor ? "Editor" : "terminal");
    const pathText = editorPath?.dir
      ? folder(editorPath.dir)
      : (p.branch ? `${folder(p.cwd)} · ${p.branch}` : folder(p.cwd));
    const pic = icon(p.program, 14, p.focused ? t.foreground : t.dim)
      || (isEditor ? svg("mods/workspace-chrome/file-text.svg").size(14).flex_none().text_color(p.focused ? t.foreground : t.dim) : null);
    const st = p.status;
    const sendEditorCmd = (action) => (_e, cx) => {
      cx.stop_propagation();
      setShared("pierre-tree-files.editor_cmd", { pane, action, seq: Date.now() });
    };
    const zoomLabel = editorInfo?.isFit ? "Fit" : `${Math.round((editorInfo?.zoom ?? 1) * 100)}%`;

    return h_flex()
      .id(`pane-head-${pane}`)
      .size_full()
      .px(14)
      .gap(8)
      .items_center()
      .when(!background, el => el.bg(t.background))
      .text_size(12.5)
      .on_hover((hovered, cx) => { this.hovered = hovered; cx.notify(); })
      .on_click(() => run("pane.focus", { pane }))
      .when(Boolean(pic), (el) => el.child(div().flex_none().opacity(p.focused || background ? 1 : 0.6).child(pic)))
      .child(div().flex_none().truncate().max_w(260).font_medium().text_color(p.focused ? t.foreground : t.muted).child(name))
      .when(Boolean(editorInfo?.isDirty), el => el.child(
        div().size(6).flex_none().rounded(3).bg(t.ansi3).tooltip("未儲存變更")
      ))
      .when(Boolean(editorInfo?.isImage && editorInfo?.imgWidth && editorInfo?.imgHeight), el => el.child(
        div().flex_none().text_size(11).text_color(t.dim).child(`${editorInfo.imgWidth}×${editorInfo.imgHeight}`)
      ))
      .when(p.zoomed, el => el.child(h_flex().id(`ph-zoomed-${pane}`).flex_none().h(20).px(7).gap(5).items_center().rounded(6)
        .bg(t.accent + "24").text_size(11).font_medium().text_color(t.accent).cursor_pointer()
        .hover(s => s.bg(t.accent + "38")).tooltip("Show all panes")
        .on_click((_e, cx) => { cx.stop_propagation(); run("pane.zoom", { pane }); })
        .child(svg("mods/pane/unzoom.svg").size(12))
        .child(`Zoomed · ${all.filter(o => o.tab === p.tab).length} panes`)))
      .child(div().flex_1().truncate().text_color(t.dim).child(pathText))
      .when(Boolean(editorInfo?.isImage), el => el.child(
        h_flex().flex_none().gap(2).items_center().children([
          div().id(`ph-zoom-out-${pane}`).size(20).flex().items_center().justify_center().rounded(4).cursor_pointer()
            .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
            .tooltip("縮小 (-)")
            .on_click(sendEditorCmd("zoom_out"))
            .child(div().font_bold().text_size(14).child("−")),
          div().id(`ph-zoom-fit-${pane}`).h(20).px(6).flex().items_center().justify_center().rounded(4).cursor_pointer()
            .text_color(editorInfo.isFit ? t.accent : t.foreground).bg(t.raised)
            .hover(s => s.bg(t.hover))
            .tooltip(editorInfo.isFit ? "點擊切換為 100% 原寸" : "點擊重置為自適應 (Fit / 0)")
            .on_click(sendEditorCmd("toggle_fit"))
            .child(div().text_size(11).font_medium().child(zoomLabel)),
          div().id(`ph-zoom-in-${pane}`).size(20).flex().items_center().justify_center().rounded(4).cursor_pointer()
            .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
            .tooltip("放大 (+)")
            .on_click(sendEditorCmd("zoom_in"))
            .child(div().font_bold().text_size(14).child("+"))
        ])
      ))
      .when(Boolean(editorInfo && !editorInfo.isImage && editorInfo.isMarkdown), el => el.child(
        h_flex().flex_none().p(2).gap(2).rounded(5).bg(t.raised).border_1().border_color(t.border).items_center().children([
          div().id(`ph-md-preview-${pane}`).h(18).px(7).flex().items_center().rounded(3).cursor_pointer()
            .text_size(11).font_medium()
            .when(editorInfo.mdPreview, b => b.bg(t.background).text_color(t.foreground))
            .when(!editorInfo.mdPreview, b => b.text_color(t.dim).hover(s => s.text_color(t.foreground)))
            .on_click(sendEditorCmd("md_preview"))
            .child("Preview"),
          div().id(`ph-md-source-${pane}`).h(18).px(7).flex().items_center().rounded(3).cursor_pointer()
            .text_size(11).font_medium()
            .when(!editorInfo.mdPreview, b => b.bg(t.background).text_color(t.foreground))
            .when(editorInfo.mdPreview, b => b.text_color(t.dim).hover(s => s.text_color(t.foreground)))
            .on_click(sendEditorCmd("md_source"))
            .child("Source")
        ])
      ))
      .when(Boolean(editorInfo && !editorInfo.isImage && editorInfo.isDirty), el => el.child(
        div().id(`ph-revert-${pane}`).size(20).flex_none().flex().items_center().justify_center().rounded(4).cursor_pointer()
          .text_color(t.muted).hover(s => s.bg(t.hover).text_color(t.foreground))
          .tooltip("放棄變更，復原為磁碟檔案")
          .on_click(sendEditorCmd("revert"))
          .child(svg("mods/pierre-tree-files-editor/icons/undo.svg").size(12))
      ))
      .when(Boolean(editorInfo && !editorInfo.isImage), el => el.child(
        div().id(`ph-save-${pane}`).size(20).flex_none().flex().items_center().justify_center().rounded(4).cursor_pointer()
          .text_color(editorInfo.isDirty ? t.foreground : t.dim).hover(s => s.bg(t.hover).text_color(t.foreground))
          .tooltip(editorInfo.isDirty ? "儲存檔案 (Ctrl+S)" : "已是最新版本")
          .on_click(sendEditorCmd("save"))
          .child(svg("mods/pierre-tree-files-editor/icons/save.svg").size(12))
      ))
      .when(st === "working", el => el.child(svg("mods/workspace-chrome/spinner.svg").size(12).flex_none().text_color(t.working).spin(900)))
      .when(st === "blocked", el => el.child(div().flex_none().px(6).h(18).flex().items_center().rounded(5).bg(t.blocked + "26").text_size(10.5).font_semibold().text_color(t.blocked).child("Needs you")))
      .when(st === "done", el => el.child(div().size(7).flex_none().rounded(4).bg(t.done)))
      .when(Boolean(editorInfo), el => el.child(div().w(1).h(14).mx(2).flex_none().bg(t.border)))
      .child(
        h_flex()
          .flex_none()
          .gap(2)
          .items_center()
          .child(this.button(t, `ph-r-${pane}`, "split-right", "pane.split", { direction: "right", pane }))
          .child(this.button(t, `ph-d-${pane}`, "split-down", "pane.split", { direction: "down", pane }))
          .child(this.button(t, `ph-z-${pane}`, p.zoomed ? "unzoom" : "zoom", "pane.zoom", { pane }))
          .child(this.button(t, `ph-x-${pane}`, "close", "pane.close", { pane }))
      );
  }
}
