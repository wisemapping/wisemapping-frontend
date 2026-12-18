# Storybook Actions and Testing Implementation

This document summarizes the implementation of Storybook actions and the smoke tests of the editor components.

## Overview

All editor component Storybook stories have been updated to properly log actions in the Storybook Actions panel. Playwright smoke tests (`playwright/storybook/stories.spec.ts`) check that every story renders and reacts to input.

## Fixed Storybook Stories

### 1. TopicStyleEditor

**File**: `src/components/action-widget/pane/topic-style-editor/TopicStyleEditor.stories.tsx`

**Actions implemented**:

- `onShapeChange` - Triggered when the topic shape is changed
- `onFillColorChange` - Triggered when the fill color is changed
- `onBorderColorChange` - Triggered when the border color is changed
- `onBorderStyleChange` - Triggered when the border style is changed
- `onConnectionStyleChange` - Triggered when the connection style is changed
- `onConnectionColorChange` - Triggered when the connection color is changed
- `closeModal` - Triggered when the modal is closed

**Implementation**: Uses a wrapper component `TopicStyleEditorWithActions` that manages state with `React.useState` and `React.useMemo` to provide stable NodeProperty instances.

### 2. TopicFontEditor

**File**: `src/components/action-widget/pane/topic-font-editor/TopicFontEditor.stories.tsx`

**Actions implemented**:

- `onFontFamilyChange` - Triggered when font family is changed
- `onFontSizeSwitch` - Triggered when font size is increased/decreased
- `onFontWeightSwitch` - Triggered when bold is toggled
- `onFontStyleSwitch` - Triggered when italic is toggled
- `onFontColorChange` - Triggered when font color is changed
- `closeModal` - Triggered when the modal is closed

**Implementation**: Uses a wrapper component `TopicFontEditorWithActions` that properly handles both `setValue` and `switchValue` methods of NodeProperty.

### 3. TopicLinkEditor

**File**: `src/components/action-widget/pane/topic-link-editor/TopicLinkEditor.stories.tsx`

**Actions implemented**:

- `onUrlChange` - Triggered when the URL is changed
- `closeModal` - Triggered when the modal is closed

**Stories**:

- Default - Empty URL
- WithExistingURL - Pre-populated with `https://www.wisemapping.com`

### 4. RichTextNoteEditor

**File**: `src/components/action-widget/pane/rich-text-note-editor/RichTextNoteEditor.stories.tsx`

**Actions implemented**:

- `onNoteChange` - Triggered when the note content is changed
- `closeModal` - Triggered when the modal is closed

**Stories**:

- Default - Empty note
- WithExistingNote - Pre-populated with rich text content

### 5. TopicIconEditor

**File**: `src/components/action-widget/pane/topic-icon-editor/TopicIconEditor.stories.tsx`

**Actions implemented**:

- `onIconChange` - Triggered when an icon (emoji or image) is selected
- `closeModal` - Triggered when the modal is closed

**Stories**:

- Default - No icon selected
- WithEmoji - Pre-selected emoji
- WithImage - Pre-selected image icon

### 6. ColorPicker

**File**: `src/components/action-widget/pane/color-picker/ColorPicker.stories.tsx`

**Actions implemented**:

- `onColorChange` - Triggered when a color is selected
- `closeModal` - Triggered when the modal is closed

**Stories**:

- Default - No color selected
- WithSelectedColor - Pre-selected red color

### 7. IconPicker

**File**: `src/components/action-widget/pane/icon-picker/IconPicker.stories.tsx`

**Actions implemented**:

- `onIconChange` - Triggered when an icon is selected
- `triggerClose` - Triggered when the picker should close

**Stories**:

- Default - No icon selected
- WithEmoji - Pre-selected emoji
- WithImage - Pre-selected image icon

**Note**: Has `chromatic: { disableSnapshot: true }` due to the emoji picker.

### 8. TopicImagePicker

**File**: `src/components/action-widget/pane/topic-image-picker/TopicImagePicker.stories.tsx`

**Actions implemented**:

- `onEmojiChange` - Triggered when an emoji is selected
- `onIconsGalleryChange` - Triggered when a gallery image is selected
- `triggerClose` - Triggered when the picker should close

**Stories**:

- Default - No selection
- WithEmoji - Pre-selected emoji
- WithImage - Pre-selected gallery image

### 9. CanvasStyleEditor

**File**: `src/components/action-widget/pane/canvas-style-editor/CanvasStyleEditor.stories.tsx`

**Actions implemented**:

- `onStyleChange` - Triggered when a canvas style is selected
- `closeModal` - Triggered when the modal is closed

**Implementation**: Uses direct `argTypes` configuration (no wrapper needed).

### 10. KeyboardShortcutHelp

**File**: `src/components/action-widget/pane/keyboard-shortcut-help/KeyboardShortcutHelp.stories.tsx`

**Actions implemented**:

- `closeModal` - Triggered when the modal is closed

**Implementation**: Uses direct `argTypes` configuration (no wrapper needed).

## Smoke Tests

`playwright/storybook/stories.spec.ts` opens each component's stories in a static Storybook build and checks that they render and react to input: one `test.describe` per component, through the `storybook` fixture of `playwright/fixtures.ts`. The tests run in the `storybook` project of `playwright.config.ts`, which builds Storybook and serves it on port 6008 itself; the editor's playground specs run in its `playground` project. See "Playwright tests" in the repository CLAUDE.md.

```sh
yarn test:integration                                  # both projects
npx playwright test --project=storybook                # the Storybook smoke tests only
npx playwright test --project=storybook --ui           # Playwright's UI mode, to debug
```

## Technical Approach

### The Wrapper Pattern

Most components use a "wrapper" pattern to properly expose actions:

```typescript
const ComponentWithActions = (props: {
  closeModal: () => void;
  onXxxChange?: (value: Type) => void;
}) => {
  const [value, setValue] = React.useState<Type>(props.initialValue);

  const model: NodeProperty<Type> = React.useMemo(
    () => ({
      getValue: () => value,
      setValue: (v: Type) => {
        setValue(v);
        props.onXxxChange?.(v);
      },
    }),
    [value, props.onXxxChange]
  );

  return <Component model={model} closeModal={props.closeModal} />;
};
```

This pattern:

1. Manages component state internally
2. Exposes callback props that Storybook can track
3. Uses `React.useMemo` to prevent unnecessary re-renders
4. Avoids infinite loops caused by Storybook's function instrumentation

### Why This Approach?

The direct use of `fn()` from `@storybook/test` inside `NodeProperty` methods caused infinite re-render loops because:

1. Storybook instruments `fn()` calls to log them
2. Components frequently call `getValue()` during render
3. This created a render → call `getValue()` → Storybook logs → re-render loop

The wrapper pattern solves this by:

1. Keeping `NodeProperty` methods simple and uninstrumented
2. Only calling the tracked callback (`onXxxChange`) when actual changes occur
3. Using `React.useMemo` to keep `NodeProperty` references stable

## Best Practices

1. **Always use wrapper components** for components with `NodeProperty` props
2. **Use `React.useMemo`** to stabilize `NodeProperty` instances
3. **Use `argTypes`** to configure actions in the Storybook meta
4. **Avoid `fn()` directly** in frequently-called methods like `getValue()`
5. **Add `chromatic: { disableSnapshot: true }`** for components with external pickers (emoji, etc.)

## Verification

To verify actions are working:

1. Start Storybook: `yarn storybook`
2. Open any story (e.g., TopicStyleEditor)
3. Open the "Actions" panel at the bottom
4. Interact with the component
5. Verify actions are logged in the panel

To verify the tests pass: `npx playwright test --project=storybook` (Storybook only), `yarn test:integration` (playground and Storybook) or `yarn test` (unit tests too).

## Files Modified

### Storybook Stories

- `src/components/action-widget/pane/topic-style-editor/TopicStyleEditor.stories.tsx`
- `src/components/action-widget/pane/topic-font-editor/TopicFontEditor.stories.tsx`
- `src/components/action-widget/pane/topic-link-editor/TopicLinkEditor.stories.tsx`
- `src/components/action-widget/pane/rich-text-note-editor/RichTextNoteEditor.stories.tsx`
- `src/components/action-widget/pane/topic-icon-editor/TopicIconEditor.stories.tsx`
- `src/components/action-widget/pane/color-picker/ColorPicker.stories.tsx` (created)
- `src/components/action-widget/pane/icon-picker/IconPicker.stories.tsx`
- `src/components/action-widget/pane/topic-image-picker/TopicImagePicker.stories.tsx`
- `src/components/action-widget/pane/canvas-style-editor/CanvasStyleEditor.stories.tsx`
- `src/components/action-widget/pane/keyboard-shortcut-help/KeyboardShortcutHelp.stories.tsx`

### Smoke Tests

- `playwright/storybook/stories.spec.ts`
- `playwright.config.ts` (the `storybook` project)

## Future Improvements

1. Consider adding visual regression testing with Percy or Chromatic
2. Add tests for keyboard interactions
3. Add tests for accessibility (a11y)
4. Add performance monitoring for component render times
