import { View, div, svg } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { theme, run, layout, agents, spaces, shared, setShared } from "herdr";

function find(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = find(child, id);
    if (found) return found;
  }
  return null;
}

export default class LeftActivityBar extends View {
  init() {
    this.lastSpaceId = (spaces() ?? []).find((s) => s.active)?.id ?? null;
  }

  render() {
    const t = theme();
    const root = layout();
    const sb = find(root, "sidebar");
    const topStack = find(root, "sidebar-top");
    const agentsNode = find(root, "agents");

    const curSpaceId = (spaces() ?? []).find((s) => s.active)?.id ?? null;
    if (curSpaceId && this.lastSpaceId && curSpaceId !== this.lastSpaceId) {
      this.lastSpaceId = curSpaceId;
      if (topStack && (topStack.active !== "spaces" || topStack.hidden)) {
        run("layout.select", { stack: "sidebar-top", child: "spaces" });
        run("layout.show", { id: "sidebar-top" });
      }
    } else if (curSpaceId && !this.lastSpaceId) {
      this.lastSpaceId = curSpaceId;
    }
    const isSidebarVisible = !sb?.hidden && (sb?.size?.px ?? 0) > 44;
    const isTopOpen = isSidebarVisible && !topStack?.hidden;
    const activeTop = topStack?.active ?? "spaces";
    const isSpacesOpen = isTopOpen && activeTop === "spaces";
    const isFilesOpen = isTopOpen && activeTop === "files";
    const isAgentsOpen = isSidebarVisible && !agentsNode?.hidden;

    const allAgents = agents() ?? [];
    const blockedCount = allAgents.filter((a) => a.status === "blocked").length;
    const workingCount = allAgents.filter((a) => a.status === "working").length;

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
        // Active indicator on left edge (VS Code style 2px bar)
        .when(active, (el) =>
          el.child(
            div()
              .absolute()
              .left(0)
              .top(8)
              .bottom(8)
              .w(2)
              .rounded(1)
              .bg(t.foreground)
          )
        )
        // Icon
        .child(
          svg(`mods/workspace-chrome/${icon}.svg`)
            .size(20)
            .text_color(active ? t.foreground : t.dim)
        )
        // Badge indicator
        .when(Boolean(badge), (el) => el.child(badge));
    };

    const agentBadge =
      blockedCount > 0
        ? div()
            .absolute()
            .right(7)
            .bottom(7)
            .size(7)
            .rounded(4)
            .bg(t.blocked)
        : workingCount > 0
        ? div()
            .absolute()
            .right(7)
            .bottom(7)
            .size(7)
            .rounded(4)
            .bg(t.working)
        : null;

    const toggleTop = (childId) => {
      const curRoot = layout();
      const curSb = find(curRoot, "sidebar");
      const curTop = find(curRoot, "sidebar-top");
      const curAgents = find(curRoot, "agents");
      const sbOpen = !curSb?.hidden && (curSb?.size?.px ?? 0) > 44;
      const topOpen = sbOpen && !curTop?.hidden;
      const agentsOpen = sbOpen && !curAgents?.hidden;

      if (topOpen && (curTop?.active ?? "spaces") === childId) {
        run("layout.hide", { id: "sidebar-top" });
        if (!agentsOpen) {
          const curW = curSb?.size?.px ?? 240;
          if (curW > 44) setShared("sidebar.user_width", curW);
          run("layout.hide", { id: "sidebar" });
        }
      } else {
        run("layout.select", { stack: "sidebar-top", child: childId });
        run("layout.show", { id: "sidebar-top" });
        if (!sbOpen) {
          run("layout.show", { id: "sidebar" });
          const savedW = shared("sidebar.user_width") ?? 240;
          run("layout.resize", { id: "sidebar", px: savedW });
        }
      }
    };

    const toggleAgents = () => {
      const curRoot = layout();
      const curSb = find(curRoot, "sidebar");
      const curTop = find(curRoot, "sidebar-top");
      const curAgents = find(curRoot, "agents");
      const sbOpen = !curSb?.hidden && (curSb?.size?.px ?? 0) > 44;
      const topOpen = sbOpen && !curTop?.hidden;
      const agentsOpen = sbOpen && !curAgents?.hidden;

      if (agentsOpen) {
        run("layout.hide", { id: "agents" });
        if (!topOpen) {
          const curW = curSb?.size?.px ?? 240;
          if (curW > 44) setShared("sidebar.user_width", curW);
          run("layout.hide", { id: "sidebar" });
        }
      } else {
        run("layout.show", { id: "agents" });
        if (!sbOpen) {
          run("layout.show", { id: "sidebar" });
          const savedW = shared("sidebar.user_width") ?? 240;
          run("layout.resize", { id: "sidebar", px: savedW });
        }
      }
    };

    return v_flex()
      .id("activity-bar-left")
      .size_full()
      .bg(t.chrome)
      .items_center()
      .py(4)
      .child(
        item(
          "btn-act-spaces",
          "sidebar",
          "工作區 (Spaces)",
          isSpacesOpen,
          () => toggleTop("spaces")
        )
      )
      .child(
        item(
          "btn-act-files",
          "files",
          "檔案總管 (Explorer)",
          isFilesOpen,
          () => toggleTop("files")
        )
      )
      .child(div().flex_1())
      .child(
        item(
          "btn-act-sessions",
          "terminal",
          "會話與代理人 (Sessions)",
          isAgentsOpen,
          toggleAgents,
          agentBadge
        )
      );
  }
}
