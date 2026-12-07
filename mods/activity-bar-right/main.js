import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, run, layout, openOverlay } from "herdr";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class RightActivityBar extends View {
  render() {
    const t = theme();
    const root = layout();
    const panel = find(root, "panel");
    const topStack = find(root, "panel-top");
    const bottomStack = find(root, "panel-bottom");

    const isPanelOpen = Boolean(panel && !panel.hidden);
    const isTopOpen = isPanelOpen && !topStack?.hidden;
    const isBottomOpen = isPanelOpen && !bottomStack?.hidden;
    const activeTop = topStack?.active ?? "changes";
    const activeBottom = bottomStack?.active ?? "openspec";

    const item = (id, icon, label, active, onClick, badge) => {
      return div()
        .id(id)
        .relative()
        .w_full()
        .h(42)
        .flex()
        .items_center()
        .justify_center()
        .cursor_pointer()
        .tooltip(label)
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => {
          cx.stop_propagation();
          onClick();
        })
        .hover((s) => s.bg(t.hover))
        // Active indicator on right edge (VS Code style 2px bar)
        .when(active, (el) =>
          el.child(
            div()
              .absolute()
              .right(0)
              .top(8)
              .bottom(8)
              .w(2)
              .rounded(1)
              .bg(t.foreground)
          )
        )
        // Icon
        .child(
          svg(icon.startsWith("mods/") ? icon : `mods/workspace-chrome/${icon}.svg`)
            .size(20)
            .text_color(active ? t.foreground : t.dim)
        )
        .when(Boolean(badge), (el) => el.child(badge));
    };

    const toggleSection = (stackId, otherStackId, childId, defaultChild) => {
      const curRoot = layout();
      const curPanel = find(curRoot, "panel");
      const curStack = find(curRoot, stackId);
      const curOther = find(curRoot, otherStackId);
      const panelOpen = Boolean(curPanel && !curPanel.hidden);
      const stackOpen = panelOpen && !curStack?.hidden;
      const otherOpen = panelOpen && !curOther?.hidden;

      if (stackOpen && (curStack?.active ?? defaultChild) === childId) {
        run("layout.hide", { id: stackId });
        if (!otherOpen) {
          run("layout.hide", { id: "panel" });
        }
      } else {
        run("layout.select", { stack: stackId, child: childId });
        run("layout.show", { id: stackId });
        if (!panelOpen) {
          run("layout.show", { id: "panel" });
        }
      }
    };

    return v_flex()
      .id("activity-bar-right")
      .size_full()
      .bg(t.chrome)
      .items_center()
      .py(4)
      .child(
        item(
          "btn-act-git",
          "git-branch",
          "版本控制與變更 (Source Control)",
          isTopOpen && activeTop === "changes",
          () => toggleSection("panel-top", "panel-bottom", "changes", "changes")
        )
      )
      .child(div().flex_1())
      .child(
        item(
          "btn-act-openspec",
          "mods/openspec/icons/list-todo.svg",
          "OpenSpec 規格與變更 (OpenSpec Changes)",
          isBottomOpen && activeBottom === "openspec",
          () => toggleSection("panel-bottom", "panel-top", "openspec", "openspec")
        )
      );
  }
}
