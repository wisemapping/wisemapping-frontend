/*
 *    Copyright [2007-2025] [wisemapping]
 *
 *   Licensed under WiseMapping Public License, Version 1.0 (the "License").
 *   It is basically the Apache License, Version 2.0 (the "License") plus the
 *   "powered by wisemapping" text requirement on every single page;
 *   you may not use this file except in compliance with the License.
 *   You may obtain a copy of the license at
 *
 *       https://github.com/wisemapping/wisemapping-open-source/blob/main/LICENSE.md
 *
 *   Unless required by applicable law or agreed to in writing, software
 *   distributed under the License is distributed on an "AS IS" BASIS,
 *   WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 *   See the License for the specific language governing permissions and
 *   limitations under the License.
 */

import type Designer from '../Designer';
import type { DesignerView } from '../Designer';
import type { FocusLayoutSnapshot } from '../layout/LayoutManager';
import type Topic from '../Topic';

interface FocusFrame {
  rootId: number;
  previousView: DesignerView;
  layoutSnapshot?: FocusLayoutSnapshot | undefined;
}

/**
 * Manages a stack-based drill-down (focus) view over the live Designer without
 * duplicating Mindmap or modifying persisted XML structure.
 *
 * Pressing F6 promotes the selected topic to a visual root at (0, 0) styled as
 * a CentralTopic, with its direct children styled as MainTopics and distributed
 * around it on both sides (in mindmap layout). Everything outside its subtree
 * is hidden via 2D visibility. Pressing Shift+F6 restores the previous level's
 * sorter, orders, position, parent link in LayoutManager, and visual styles.
 */
class FocusMode {
  private readonly _designer: Designer;

  private _stack: FocusFrame[] = [];

  constructor(designer: Designer) {
    this._designer = designer;
  }

  isActive(): boolean {
    return this._stack.length > 0;
  }

  getDepth(): number {
    return this._stack.length;
  }

  getRootId(): number | undefined {
    const top = this._stack[this._stack.length - 1];
    return top?.rootId;
  }

  getRootTopic(): Topic | undefined {
    const rootId = this.getRootId();
    if (rootId === undefined) {
      return undefined;
    }
    return this._designer.getModel().findTopicById(rootId);
  }

  /**
   * Returns true when focus mode is inactive or when `topic` is the current
   * focus root or one of its descendants.
   */
  isInScope(topic: Topic): boolean {
    const root = this.getRootTopic();
    if (!root) {
      return true;
    }
    let current: Topic | undefined = topic;
    while (current) {
      if (current === root) {
        return true;
      }
      current = current.getParent();
    }
    return false;
  }

  /**
   * Pushes `topic` as the new visual central root, hiding everything outside
   * its subtree, redistributing its children around it, and framing the view.
   */
  enter(topic: Topic): boolean {
    const rootId = topic.getId();

    if (this.getRootId() === rootId) {
      return false;
    }

    if (!this.isActive() && topic.isCentralTopic()) {
      return false;
    }

    if (!this.isInScope(topic)) {
      return false;
    }

    const previousRoot = this.getRootTopic();
    if (previousRoot) {
      previousRoot.setFocusRoot?.(false);
    }

    const previousView = this._designer.captureView();
    const layoutManager = this._tryGetLayoutManager();
    const layoutSnapshot = layoutManager?.enterFocusRoot(rootId);

    this._stack.push({ rootId, previousView, layoutSnapshot });
    topic.setFocusRoot?.(true);

    this._redrawSubtreeStyles(previousRoot);
    this._redrawSubtreeStyles(topic);
    layoutManager?.layout(true);

    this.reconcileVisibility();
    this._designer.goToNode(topic);
    this._fitCurrentScope(true);
    return true;
  }

  /**
   * Pops one focus level and restores visibility, layout, styles, and viewport
   * of the previous level (or the full map when the stack becomes empty).
   */
  exitLevel(): boolean {
    const popped = this._stack.pop();
    if (!popped) {
      return false;
    }

    const model = this._designer.getModel();
    const layoutManager = this._tryGetLayoutManager();
    const restoredTopic = model.findTopicById(popped.rootId);
    if (restoredTopic) {
      restoredTopic.setFocusRoot?.(false);
    }

    if (popped.layoutSnapshot && layoutManager) {
      layoutManager.exitFocusRoot(popped.layoutSnapshot);
    }

    const nextRoot = this.getRootTopic();
    if (nextRoot) {
      nextRoot.setFocusRoot?.(true);
    }

    this._redrawSubtreeStyles(restoredTopic);
    this._redrawSubtreeStyles(nextRoot);
    layoutManager?.layout(true);

    this.reconcileVisibility();

    if (restoredTopic && this.isInScope(restoredTopic)) {
      this._designer.goToNode(restoredTopic);
    } else {
      const target = nextRoot ?? model.getCentralTopic();
      this._designer.goToNode(target);
    }

    this._designer.restoreView(popped.previousView);
    return true;
  }

  /**
   * Clears the focus stack and restores full-map layout, styles, and visibility.
   */
  reset(): void {
    if (!this.isActive()) {
      return;
    }
    const model = this._designer.getModel();
    const layoutManager = this._tryGetLayoutManager();
    const baseView = this._stack[0]?.previousView;
    const framesToRestore = [...this._stack].reverse();
    this._stack = [];

    framesToRestore.forEach((frame) => {
      const topic = model.findTopicById(frame.rootId);
      if (topic) {
        topic.setFocusRoot?.(false);
      }
      if (frame.layoutSnapshot && layoutManager) {
        layoutManager.exitFocusRoot(frame.layoutSnapshot);
      }
      this._redrawSubtreeStyles(topic);
    });

    if (model.getTopics().length > 0) {
      layoutManager?.layout(true);
      this.reconcileVisibility();
      if (baseView) {
        this._designer.restoreView(baseView);
      }
    }
  }

  /**
   * Re-applies 2D visibility for the current focus scope (or restores the full
   * map when inactive). Safe to call after commands, undo/redo, or loadMap.
   */
  reconcileVisibility(): void {
    const model = this._designer.getModel();
    const topics = model.getTopics();
    const relationships = model.getRelationships();

    if (!this.isActive()) {
      topics
        .filter((topic) => !topic.getParent())
        .forEach((root) => root.setVisibility(true, 0));

      relationships.forEach((rel) => {
        const src = rel.getSourceTopic();
        const dst = rel.getTargetTopic();
        rel.setVisibility(src.isVisible() && dst.isVisible(), 0);
      });
      return;
    }

    const root = this._unwindMissingRoots();
    if (!root) {
      topics
        .filter((topic) => !topic.getParent())
        .forEach((branchRoot) => branchRoot.setVisibility(true, 0));
      relationships.forEach((rel) => {
        const src = rel.getSourceTopic();
        const dst = rel.getTargetTopic();
        rel.setVisibility(src.isVisible() && dst.isVisible(), 0);
      });
      return;
    }

    const allowedIds = this._collectSubtreeIds(root);

    topics.forEach((topic) => {
      if (!allowedIds.has(topic.getId())) {
        topic.setVisibility(false, 0);
      }
    });

    // Ensure the focus root and its non-collapsed descendants are visible,
    // while keeping the connection line up to the hidden parent invisible.
    root.setVisibility(true, 0);
    root.getOutgoingLine()?.setVisibility(false, 0);

    relationships.forEach((rel) => {
      const src = rel.getSourceTopic();
      const dst = rel.getTargetTopic();
      const visible =
        allowedIds.has(src.getId()) &&
        allowedIds.has(dst.getId()) &&
        src.isVisible() &&
        dst.isVisible();
      rel.setVisibility(visible, 0);
    });

    model.filterSelectedTopics().forEach((selected) => {
      if (!allowedIds.has(selected.getId())) {
        selected.setOnFocus(false);
      }
    });
    model.filterSelectedRelationships().forEach((selectedRel) => {
      const srcId = selectedRel.getSourceTopic().getId();
      const dstId = selectedRel.getTargetTopic().getId();
      if (!allowedIds.has(srcId) || !allowedIds.has(dstId)) {
        selectedRel.setOnFocus(false);
      }
    });
  }

  private _unwindMissingRoots(): Topic | undefined {
    const model = this._designer.getModel();
    const layoutManager = this._tryGetLayoutManager();
    while (this._stack.length > 0) {
      const top = this._stack[this._stack.length - 1];
      const topic = top ? model.findTopicById(top.rootId) : undefined;
      if (topic) {
        if (!topic.isFocusRoot?.()) {
          topic.setFocusRoot?.(true);
          this._redrawSubtreeStyles(topic);
        }
        return topic;
      }
      const removed = this._stack.pop();
      if (removed?.layoutSnapshot && layoutManager) {
        layoutManager.exitFocusRoot(removed.layoutSnapshot);
      }
    }
    return undefined;
  }

  private _redrawSubtreeStyles(root: Topic | undefined): void {
    if (!root || !root.redraw) {
      return;
    }
    const variant = root.getThemeVariant?.() ?? 'light';
    root.redraw(variant, true);
    root.getChildren().forEach((child) => {
      child.redraw?.(variant, true);
      child.getOutgoingLine()?.redraw();
    });
  }

  private _tryGetLayoutManager() {
    try {
      return this._designer.getLayoutManager?.();
    } catch {
      return undefined;
    }
  }

  private _collectSubtreeIds(root: Topic): Set<number> {
    const ids = new Set<number>();
    const walk = (node: Topic): void => {
      ids.add(node.getId());
      node.getChildren().forEach(walk);
    };
    walk(root);
    return ids;
  }

  private _fitCurrentScope(animate: boolean): void {
    const root = this.getRootTopic();
    if (!root) {
      return;
    }
    const visible = this._designer
      .getModel()
      .getTopics()
      .filter((topic) => this.isInScope(topic) && topic.isVisible());
    this._designer.fitTopics(visible, { animate });
  }
}

export default FocusMode;
