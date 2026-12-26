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
import type Designer from '../../../src/components/Designer';
import type { DesignerView } from '../../../src/components/Designer';
import type Topic from '../../../src/components/Topic';

interface MockLine {
  visible: boolean;
  setVisibility: jest.Mock<void, [boolean, number?]>;
}

interface MockTopic {
  id: number;
  central: boolean;
  parent?: MockTopic;
  children: MockTopic[];
  visible: boolean;
  onFocus: boolean;
  shrunken: boolean;
  outgoingLine?: MockLine | undefined;
  getId: () => number;
  isCentralTopic: () => boolean;
  getParent: () => MockTopic | undefined;
  getChildren: () => MockTopic[];
  isVisible: () => boolean;
  areChildrenShrunken: () => boolean;
  isOnFocus: () => boolean;
  setOnFocus: jest.Mock<void, [boolean]>;
  getOutgoingLine: () => MockLine | undefined;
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
  };
  return line;
};

const makeTopic = (id: number, central = false, shrunken = false): MockTopic => {
  const topic: MockTopic = {
    id,
    central,
    children: [],
    visible: true,
    onFocus: false,
    shrunken,
    outgoingLine: central ? undefined : makeLine(),
    getId: () => id,
    isCentralTopic: () => central,
    getParent: () => topic.parent,
    getChildren: () => topic.children,
    isVisible: () => topic.visible,
    areChildrenShrunken: () => topic.shrunken,
    isOnFocus: () => topic.onFocus,
    setOnFocus: jest.fn((value: boolean) => {
      topic.onFocus = value;
    }),
    getOutgoingLine: () => topic.outgoingLine,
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

  const designer = {
    getModel: () => ({
      getTopics: () => topics,
      getRelationships: () => relationships,
      getCentralTopic: () => root,
      findTopicById: (id: number) => topics.find((t) => t.id === id),
      filterSelectedTopics: () => topics.filter((t) => t.onFocus),
      filterSelectedRelationships: () => relationships.filter((r) => r.onFocus),
    }),
    captureView,
    restoreView,
    goToNode,
    fitTopics,
  } as unknown as Designer;

  const focusMode = new FocusMode(designer);

  return {
    focusMode,
    designer,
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

  it('focuses a branch and hides nodes, parent edge, and cross relationships outside it', () => {
    const { focusMode, root, a, b, a1, a2, a1x, b1, relInside, relCross, fitTopics, goToNode } =
      buildFixture();

    const entered = focusMode.enter(a as unknown as Topic);
    expect(entered).toBe(true);
    expect(focusMode.isActive()).toBe(true);
    expect(focusMode.getDepth()).toBe(1);
    expect(focusMode.getRootId()).toBe(a.id);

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

  it('supports multi-level drill-down and exits one level at a time', () => {
    const { focusMode, root, a, a1, a2, a1x, b, restoreView, goToNode } = buildFixture();

    expect(focusMode.enter(a as unknown as Topic)).toBe(true);
    expect(focusMode.enter(a as unknown as Topic)).toBe(false); // duplicate top is no-op
    expect(focusMode.enter(a1 as unknown as Topic)).toBe(true);
    expect(focusMode.getDepth()).toBe(2);
    expect(focusMode.getRootId()).toBe(a1.id);

    expect(a1.visible).toBe(true);
    expect(a1x.visible).toBe(true);
    expect(a1.outgoingLine?.visible).toBe(false);
    expect(a.visible).toBe(false);
    expect(a2.visible).toBe(false);

    // Exit back to level 1 (a)
    expect(focusMode.exitLevel()).toBe(true);
    expect(focusMode.getDepth()).toBe(1);
    expect(focusMode.getRootId()).toBe(a.id);
    expect(a.visible).toBe(true);
    expect(a1.visible).toBe(true);
    expect(a2.visible).toBe(true);
    expect(root.visible).toBe(false);
    expect(b.visible).toBe(false);
    expect(goToNode).toHaveBeenLastCalledWith(a1);

    // Exit back to full map
    expect(focusMode.exitLevel()).toBe(true);
    expect(focusMode.isActive()).toBe(false);
    expect(root.visible).toBe(true);
    expect(b.visible).toBe(true);
    expect(a.outgoingLine?.visible).toBe(true);
    expect(restoreView).toHaveBeenCalledTimes(2);

    // Exiting when already at root is a no-op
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

  it('unwinds gracefully when the focused root topic disappears (e.g. undo)', () => {
    const { focusMode, root, a, a1, removeTopic } = buildFixture();
    focusMode.enter(a as unknown as Topic);
    focusMode.enter(a1 as unknown as Topic);

    removeTopic(a1.id);
    focusMode.reconcileVisibility();

    expect(focusMode.getRootId()).toBe(a.id);
    expect(a.visible).toBe(true);
    expect(root.visible).toBe(false);
  });

  it('rejects entering a topic outside the active focus scope', () => {
    const { focusMode, a, b } = buildFixture();
    focusMode.enter(a as unknown as Topic);
    expect(focusMode.enter(b as unknown as Topic)).toBe(false);
    expect(focusMode.getRootId()).toBe(a.id);
  });

  it('resets focus stack and restores full visibility', () => {
    const { focusMode, root, a, b, restoreView } = buildFixture();
    focusMode.enter(a as unknown as Topic);
    focusMode.reset();

    expect(focusMode.isActive()).toBe(false);
    expect(root.visible).toBe(true);
    expect(b.visible).toBe(true);
    expect(restoreView).toHaveBeenCalledTimes(1);
  });
});
