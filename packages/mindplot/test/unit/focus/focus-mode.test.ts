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
import FocusMode from '../../../src/components/focus/FocusMode';
import LayoutManager from '../../../src/components/layout/LayoutManager';
import type Designer from '../../../src/components/Designer';
import type { DesignerView } from '../../../src/components/Designer';
import type Topic from '../../../src/components/Topic';

interface MockLine {
  visible: boolean;
  setVisibility: jest.Mock<void, [boolean, number?]>;
  redraw: jest.Mock<void, []>;
}

interface MockTopic {
  id: number;
  central: boolean;
  focusRoot: boolean;
  parent?: MockTopic;
  children: MockTopic[];
  visible: boolean;
  onFocus: boolean;
  shrunken: boolean;
  outgoingLine?: MockLine | undefined;
  getId: () => number;
  isCentralTopic: () => boolean;
  isFocusRoot: () => boolean;
  setFocusRoot: jest.Mock<void, [boolean]>;
  isVisualRoot: () => boolean;
  getParent: () => MockTopic | undefined;
  getChildren: () => MockTopic[];
  isVisible: () => boolean;
  areChildrenShrunken: () => boolean;
  isOnFocus: () => boolean;
  setOnFocus: jest.Mock<void, [boolean]>;
  getOutgoingLine: () => MockLine | undefined;
  getThemeVariant: () => 'light';
  redraw: jest.Mock<void, ['light' | 'dark', boolean?]>;
  setVisibility: jest.Mock<void, [boolean, number?]>;
}

interface MockRelationship {
  source: MockTopic;
  target: MockTopic;
  visible: boolean;
  onFocus: boolean;
  getSourceTopic: () => MockTopic;
  getTargetTopic: () => MockTopic;
  setVisibility: jest.Mock<void, [boolean, number?]>;
  setOnFocus: jest.Mock<void, [boolean]>;
}

const makeLine = (): MockLine => {
  const line: MockLine = {
    visible: true,
    setVisibility: jest.fn((value: boolean) => {
      line.visible = value;
    }),
    redraw: jest.fn(),
  };
  return line;
};

const makeTopic = (id: number, central = false, shrunken = false): MockTopic => {
  const topic: MockTopic = {
    id,
    central,
    focusRoot: false,
    children: [],
    visible: true,
    onFocus: false,
    shrunken,
    outgoingLine: central ? undefined : makeLine(),
    getId: () => id,
    isCentralTopic: () => central,
    isFocusRoot: () => topic.focusRoot,
    setFocusRoot: jest.fn((value: boolean) => {
      topic.focusRoot = value;
    }),
    isVisualRoot: () => topic.central || topic.focusRoot,
    getParent: () => topic.parent,
    getChildren: () => topic.children,
    isVisible: () => topic.visible,
    areChildrenShrunken: () => topic.shrunken,
    isOnFocus: () => topic.onFocus,
    setOnFocus: jest.fn((value: boolean) => {
      topic.onFocus = value;
    }),
    getOutgoingLine: () => topic.outgoingLine,
    getThemeVariant: () => 'light',
    redraw: jest.fn(),
    setVisibility: jest.fn((value: boolean) => {
      topic.visible = value;
      if (topic.outgoingLine) {
        topic.outgoingLine.visible = value;
      }
      const childVisibility = value ? !topic.shrunken : false;
      topic.children.forEach((child) => child.setVisibility(childVisibility));
    }),
  };
  return topic;
};

const connect = (parent: MockTopic, child: MockTopic): void => {
  child.parent = parent;
  parent.children.push(child);
};

const makeRelationship = (source: MockTopic, target: MockTopic): MockRelationship => {
  const rel: MockRelationship = {
    source,
    target,
    visible: true,
    onFocus: false,
    getSourceTopic: () => source,
    getTargetTopic: () => target,
    setVisibility: jest.fn((value: boolean) => {
      rel.visible = value;
    }),
    setOnFocus: jest.fn((value: boolean) => {
      rel.onFocus = value;
    }),
  };
  return rel;
};

const buildFixture = () => {
  const root = makeTopic(0, true);
  const a = makeTopic(1);
  const b = makeTopic(2);
  const a1 = makeTopic(11);
  const a2 = makeTopic(12);
  const a1x = makeTopic(111);
  const b1 = makeTopic(21);

  connect(root, a);
  connect(root, b);
  connect(a, a1);
  connect(a, a2);
  connect(a1, a1x);
  connect(b, b1);

  let topics: MockTopic[] = [root, a, b, a1, a2, a1x, b1];
  const relInside = makeRelationship(a1, a2);
  const relCross = makeRelationship(a1, b1);
  const relationships: MockRelationship[] = [relInside, relCross];

  let viewCounter = 0;
  const captureView = jest.fn((): DesignerView => {
    viewCounter += 1;
    return {
      viewport: { zoom: viewCounter, origin: { x: viewCounter * 10, y: viewCounter * 20 } },
      zoom: viewCounter,
      lastFit: undefined,
    };
  });
  const restoreView = jest.fn();
  const goToNode = jest.fn((node: MockTopic) => {
    topics.forEach((t) => {
      t.onFocus = t === node;
    });
  });
  const fitTopics = jest.fn();

  const layoutManager = {
    enterFocusRoot: jest.fn((rootId: number) => ({ rootId })),
    exitFocusRoot: jest.fn(),
    layout: jest.fn(),
  };

  const designer = {
    getModel: () => ({
      getTopics: () => topics,
      getRelationships: () => relationships,
      getCentralTopic: () => root,
      findTopicById: (id: number) => topics.find((t) => t.id === id),
      filterSelectedTopics: () => topics.filter((t) => t.onFocus),
      filterSelectedRelationships: () => relationships.filter((r) => r.onFocus),
    }),
    getLayoutManager: () => layoutManager,
    captureView,
    restoreView,
    goToNode,
    fitTopics,
  } as unknown as Designer;

  const focusMode = new FocusMode(designer);

  return {
    focusMode,
    designer,
    layoutManager,
    root,
    a,
    b,
    a1,
    a2,
    a1x,
    b1,
    relInside,
    relCross,
    captureView,
    restoreView,
    goToNode,
    fitTopics,
    removeTopic: (id: number) => {
      topics = topics.filter((t) => t.id !== id);
    },
  };
};

describe('FocusMode', () => {
  it('starts inactive with full scope', () => {
    const { focusMode, a, b } = buildFixture();
    expect(focusMode.isActive()).toBe(false);
    expect(focusMode.getDepth()).toBe(0);
    expect(focusMode.getRootId()).toBeUndefined();
    expect(focusMode.isInScope(a as unknown as Topic)).toBe(true);
    expect(focusMode.isInScope(b as unknown as Topic)).toBe(true);
  });

  it('ignores focusing CentralTopic when not in focus mode', () => {
    const { focusMode, root } = buildFixture();
    expect(focusMode.enter(root as unknown as Topic)).toBe(false);
    expect(focusMode.isActive()).toBe(false);
  });

  it('promotes focused node to visual root, re-layouts, and hides outside nodes', () => {
    const {
      focusMode,
      layoutManager,
      root,
      a,
      b,
      a1,
      a2,
      a1x,
      b1,
      relInside,
      relCross,
      fitTopics,
      goToNode,
    } = buildFixture();

    const entered = focusMode.enter(a as unknown as Topic);
    expect(entered).toBe(true);
    expect(focusMode.isActive()).toBe(true);
    expect(focusMode.getDepth()).toBe(1);
    expect(focusMode.getRootId()).toBe(a.id);

    // Visual central-topic promotion
    expect(a.isFocusRoot()).toBe(true);
    expect(a.isVisualRoot()).toBe(true);
    expect(a.redraw).toHaveBeenCalledWith('light', true);
    expect(a1.redraw).toHaveBeenCalledWith('light', true);
    expect(a2.redraw).toHaveBeenCalledWith('light', true);
    expect(layoutManager.enterFocusRoot).toHaveBeenCalledWith(a.id);
    expect(layoutManager.layout).toHaveBeenCalledWith(true);

    expect(a.visible).toBe(true);
    expect(a1.visible).toBe(true);
    expect(a2.visible).toBe(true);
    expect(a1x.visible).toBe(true);
    expect(a.outgoingLine?.visible).toBe(false);

    expect(root.visible).toBe(false);
    expect(b.visible).toBe(false);
    expect(b1.visible).toBe(false);

    expect(relInside.visible).toBe(true);
    expect(relCross.visible).toBe(false);

    expect(goToNode).toHaveBeenCalledWith(a);
    expect(fitTopics).toHaveBeenCalled();
  });

  it('supports multi-level drill-down and restores each level on exit', () => {
    const { focusMode, layoutManager, root, a, a1, a2, a1x, b, restoreView, goToNode } =
      buildFixture();

    expect(focusMode.enter(a as unknown as Topic)).toBe(true);
    expect(focusMode.enter(a as unknown as Topic)).toBe(false);
    expect(focusMode.enter(a1 as unknown as Topic)).toBe(true);
    expect(focusMode.getDepth()).toBe(2);
    expect(focusMode.getRootId()).toBe(a1.id);

    // Only deepest focus root carries the visual root flag
    expect(a.isFocusRoot()).toBe(false);
    expect(a1.isFocusRoot()).toBe(true);

    expect(a1.visible).toBe(true);
    expect(a1x.visible).toBe(true);
    expect(a1.outgoingLine?.visible).toBe(false);
    expect(a.visible).toBe(false);
    expect(a2.visible).toBe(false);

    // Exit back to level 1 (a)
    expect(focusMode.exitLevel()).toBe(true);
    expect(focusMode.getDepth()).toBe(1);
    expect(focusMode.getRootId()).toBe(a.id);
    expect(a1.isFocusRoot()).toBe(false);
    expect(a.isFocusRoot()).toBe(true);
    expect(layoutManager.exitFocusRoot).toHaveBeenCalledTimes(1);
    expect(a.visible).toBe(true);
    expect(a1.visible).toBe(true);
    expect(a2.visible).toBe(true);
    expect(root.visible).toBe(false);
    expect(b.visible).toBe(false);
    expect(goToNode).toHaveBeenLastCalledWith(a1);

    // Exit back to full map
    expect(focusMode.exitLevel()).toBe(true);
    expect(focusMode.isActive()).toBe(false);
    expect(a.isFocusRoot()).toBe(false);
    expect(layoutManager.exitFocusRoot).toHaveBeenCalledTimes(2);
    expect(root.visible).toBe(true);
    expect(b.visible).toBe(true);
    expect(a.outgoingLine?.visible).toBe(true);
    expect(restoreView).toHaveBeenCalledTimes(2);

    expect(focusMode.exitLevel()).toBe(false);
  });

  it('preserves originally collapsed branches when exiting focus mode', () => {
    const { focusMode, a, b, b1 } = buildFixture();
    b.shrunken = true;
    b1.visible = false;

    focusMode.enter(a as unknown as Topic);
    focusMode.exitLevel();

    expect(b.visible).toBe(true);
    expect(b1.visible).toBe(false);
  });

  it('unwinds gracefully and restores focus flag when root disappears', () => {
    const { focusMode, root, a, a1, removeTopic } = buildFixture();
    focusMode.enter(a as unknown as Topic);
    focusMode.enter(a1 as unknown as Topic);

    removeTopic(a1.id);
    focusMode.reconcileVisibility();

    expect(focusMode.getRootId()).toBe(a.id);
    expect(a.isFocusRoot()).toBe(true);
    expect(a.visible).toBe(true);
    expect(root.visible).toBe(false);
  });

  it('rejects entering a topic outside the active focus scope', () => {
    const { focusMode, a, b } = buildFixture();
    focusMode.enter(a as unknown as Topic);
    expect(focusMode.enter(b as unknown as Topic)).toBe(false);
    expect(focusMode.getRootId()).toBe(a.id);
  });

  it('resets focus stack and restores all layout snapshots', () => {
    const { focusMode, layoutManager, root, a, b, restoreView } = buildFixture();
    focusMode.enter(a as unknown as Topic);
    focusMode.reset();

    expect(focusMode.isActive()).toBe(false);
    expect(a.isFocusRoot()).toBe(false);
    expect(layoutManager.exitFocusRoot).toHaveBeenCalledTimes(1);
    expect(root.visible).toBe(true);
    expect(b.visible).toBe(true);
    expect(restoreView).toHaveBeenCalledTimes(1);
  });

  it('centers the focused node and balances children on both sides in LayoutManager', () => {
    const manager = new LayoutManager(0, { width: 100, height: 40 }, 'mindmap');
    manager.addNode(1, { width: 80, height: 30 }, { x: 200, y: 0 });
    manager.connectNode(0, 1, 0);

    manager.addNode(11, { width: 80, height: 30 }, { x: 350, y: -40 });
    manager.addNode(12, { width: 80, height: 30 }, { x: 350, y: 0 });
    manager.addNode(13, { width: 80, height: 30 }, { x: 350, y: 40 });
    manager.connectNode(1, 11, 0);
    manager.connectNode(1, 12, 1);
    manager.connectNode(1, 13, 2);

    manager.layout(true);
    const beforePos = { ...manager.find(1).getPosition() };

    const snapshot = manager.enterFocusRoot(1);
    expect(snapshot).toBeDefined();
    manager.layout(true);

    // Focused node moved to origin
    expect(manager.find(1).getPosition()).toEqual({ x: 0, y: 0 });

    // Children distributed on BOTH right (x > 0) and left (x < 0)
    const childXs = [11, 12, 13].map((id) => manager.find(id).getPosition().x);
    expect(childXs.some((x) => x > 0)).toBe(true);
    expect(childXs.some((x) => x < 0)).toBe(true);

    // Restoring puts node, orders, and positions back as they were
    manager.exitFocusRoot(snapshot!);
    manager.layout(true);

    expect(manager.find(1).getPosition().x).toBeCloseTo(beforePos.x, 1);
    expect(manager.find(11).getOrder()).toBe(0);
    expect(manager.find(12).getOrder()).toBe(1);
    expect(manager.find(13).getOrder()).toBe(2);
  });
});
