import { expect } from '@playwright/test';

// What happens on screen in each chapter. `d` is the Director of record.mjs; the words are in
// captions.<locale>.json.
const inEditor = async (d) => {
  await d.openEditor();
};

export const chapters = {
  create: {
    async setup(d) {
      await d.open('/c/maps');
      await d.app.locator('tbody tr').nth(3).waitFor();
    },
    async run(d) {
      await d.say('new');
      await d.pause(900);
      await d.click(d.app.getByTestId('create'));
      await d.say('name');
      await d.click(d.app.locator('input[name="title"]'));
      await d.type(d.word('Trip to Japan'));
      await d.pause(500);
      await d.click(d.app.getByRole('dialog').getByRole('button', { name: d.label('Create') }));
      await d.topic(1).waitFor();
      await d.say('open');
      await d.moveTo(d.app.getByTestId('app-bar-title'));
    },
  },

  ideas: {
    setup: inEditor,
    async run(d) {
      await d.say('child');
      await d.zoom(1.35, d.topic(1), { dx: 170 });
      await d.click(d.text('Trip to Japan'));
      await d.moveAside(-190, 150);
      await d.pause(700);
      await d.addTopic('Tab', 'Cities');
      await d.pause(600);
      await d.say('sibling');
      for (const text of ['Food', 'Budget', 'Packing']) {
        await d.addTopic('Enter', text);
      }
      await d.say('deeper');
      await d.click(d.text('Cities'));
      await d.moveAside(-190, -90);
      await d.addTopic('Tab', 'Tokyo');
      await d.addTopic('Enter', 'Kyoto');
      await d.zoom(1);
    },
  },

  organise: {
    setup: inEditor,
    async run(d) {
      await d.say('drag');
      await d.zoom(1.35, d.topic(1));
      await d.dragTopic('Osaka', 'Kyoto');
      await d.expectAbove('Osaka', 'Kyoto');
      await d.pause(900);
      await d.say('edit');
      await d.doubleClick(d.text('Money'));
      await d.pause(400);
      await d.page.keyboard.press('ControlOrMeta+a');
      await d.type(d.word('Budget'));
      await d.press('Enter');
      await expect(d.text('Money')).toHaveCount(0);
      await expect(d.text('Budget')).toBeVisible();
      await d.pause(600);
      await d.say('undo');
      await d.zoom(1);
      await d.click(d.text('Sushi'));
      await d.press('Delete');
      await expect(d.text('Sushi')).toHaveCount(0);
      await d.pause(900);
      await d.click(d.button('Undo'));
      await d.text('Sushi').waitFor();
    },
  },

  style: {
    setup: inEditor,
    async run(d) {
      await d.say('theme');
      await d.click(d.button('Theme', true));
      await d.pause(500);
      await d.click(d.app.getByRole('dialog').getByText(d.label('Sunrise'), { exact: true }));
      await d.pause(400);
      await d.click(d.button('Apply Theme'));
      await d.pause(1200);
      await d.say('icon');
      await d.click(d.text('Food'));
      await d.click(d.button('Add Icon'));
      await d.app.locator('button.epr-emoji:visible').first().waitFor();
      await d.click(d.app.locator('.epr-search-container input'));
      await d.type('ramen');
      await d.pause(600);
      await expect(d.app.locator('button.epr-emoji:visible')).toHaveCount(1);
      await d.click(d.app.locator('button.epr-emoji:visible').first());
      await expect(d.topic(6)).toContainText('🍜');
      await d.pause(500);
      await d.closePanel();
      await d.say('shape');
      await d.click(d.text('Budget'));
      await d.click(d.button('Style Topic & Connections'));
      await d.pause(400);
      const corner = () => d.topic(9).locator(':scope > rect').last().getAttribute('rx');
      const before = await corner();
      await d.click(d.app.getByRole('button', { name: /^rect[aá]ng(le|ulo) shape$/i }).first());
      await expect.poll(corner).not.toBe(before);
      await d.pause(500);
      await d.closePanel();
    },
  },

  details: {
    setup: inEditor,
    async run(d) {
      await d.say('note');
      await d.click(d.text('Kyoto'));
      await d.click(d.button('Add Note'));
      await d.app.locator('[contenteditable="true"]').first().waitFor();
      await d.type(d.word('Three nights. Visit Fushimi Inari early, before the crowds.'));
      await d.click(d.button('Accept'));
      await d.pause(500);
      await d.say('hover');
      await d.moveTo(d.canvas.locator('[test-id="topic-note-icon"]').first());
      await d.pause(1500);
      await d.say('task');
      await d.click(d.text('Passport'));
      await d.click(d.button('Task'));
      await d.pause(400);
      await d.click(d.app.getByRole('switch', { name: d.label('Task') }));
      await d.pause(600);
      await d.closePanel();
      await d.say('progress');
      const task = d.topic(13).locator('[test-id="topic-task-icon"]');
      await d.zoom(1.5, d.text('Passport'));
      for (let i = 0; i < 4; i += 1) {
        await d.click(task, 350);
        await d.pause(500);
      }
      await expect(task.locator('title')).toHaveText('100%');
      await d.zoom(1);
    },
  },

  views: {
    setup: inEditor,
    async run(d) {
      const layout = async (name) => {
        await d.click(d.app.getByTestId('app-bar-layout-button'));
        await d.pause(300);
        await d.click(d.app.getByRole('dialog').getByText(d.label(name), { exact: true }));
        await d.pause(250);
        await d.click(d.button('Accept'));
        await d.pause(1700);
      };
      await d.say('layout');
      await layout('Tree');
      await layout('Mindmap');
      await d.say('outline');
      await d.click(d.button('Outline'));
      await d.pause(2600);
      await d.click(d.button('Mind Map'));
      await d.pause(400);
      await d.say('present');
      await d.click(d.button('Present', true));
      await d.pause(1500);
      for (let i = 0; i < 3; i += 1) {
        await d.press('ArrowRight', '→');
        await d.pause(1500);
      }
      await expect(d.app.getByRole('toolbar', { name: d.label('Presentation') })).toContainText(
        '4 /',
      );
      await d.press('Escape', 'Esc');
      await d.pause(500);
    },
  },

  share: {
    setup: inEditor,
    async run(d) {
      await d.say('invite');
      await d.click(d.app.getByTestId('app-bar-share-button'));
      await d.pause(400);
      await d.click(d.app.getByRole('dialog').getByRole('textbox').first());
      await d.type('noa@example.com');
      await d.pause(400);
      await d.click(d.app.getByRole('dialog').getByRole('button', { name: d.label('Share') }));
      await expect(d.app.getByRole('dialog').getByText('noa@example.com').first()).toBeVisible();
      await d.pause(1300);
      await d.click(
        d.app
          .getByRole('dialog')
          .getByRole('button', { name: d.label('Close') })
          .last(),
      );
      await d.pause(300);
      await d.say('export');
      await d.click(d.app.getByTestId('app-bar-export-button'));
      await d.pause(700);
      await d.click(d.app.getByRole('dialog').getByRole('combobox').first());
      await d.pause(1200);
    },
  },
};
