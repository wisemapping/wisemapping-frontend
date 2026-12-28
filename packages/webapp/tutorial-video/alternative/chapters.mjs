import { expect } from '@playwright/test';
import { freeMindFile, title } from './maps.mjs';

// What happens on screen in each chapter, as in ../chapters.mjs. A chapter that is only a card has
// its texts in captions.<locale>.json.
const inEditor = (d) => d.openEditor();
const inMapsList = async (d) => {
  await d.open('/c/maps');
  await d.app.locator('tbody tr').nth(3).waitFor();
};

export const chapters = {
  free: {
    setup: inMapsList,
    async run(d) {
      const rows = d.app.locator('tbody tr');
      await d.say('maps');
      for (const row of [0, 2, 4, 6]) {
        await d.moveTo(rows.nth(row), 700);
        await d.pause(350);
      }
      await d.say('find');
      const all = await rows.count();
      await d.click(d.app.getByRole('textbox', { name: d.label('Search maps') }));
      await d.type(d.word('Team roadmap').split(' ')[0]);
      await expect.poll(() => rows.count()).toBeLessThan(all);
      await d.pause(900);
    },
  },

  import: {
    setup: inMapsList,
    async run(d) {
      await d.say('file');
      await d.pause(1500);
      await d.click(d.app.getByTestId('import'));
      const dialog = d.app.getByRole('dialog');
      await d.pause(900);
      const chooser = d.page.waitForEvent('filechooser');
      await d.click(dialog.getByText(d.label('Choose a file')));
      await (
        await chooser
      ).setFiles({
        name: `${d.word(title)}.mm`,
        mimeType: 'application/xml',
        buffer: Buffer.from(freeMindFile(d.word)),
      });
      await expect(dialog.locator('input[name="title"]')).toHaveValue(d.word(title));
      await expect(dialog.getByRole('alert')).toHaveCount(0);
      await d.pause(900);
      await d.click(dialog.getByRole('button', { name: d.label('Import'), exact: true }));
      await d.topic(1).waitFor();
      await expect(d.text('Newsletter')).toBeVisible();
      await d.say('opened');
      await d.moveTo(d.text('Newsletter'));
    },
  },

  fast: {
    setup: inEditor,
    async run(d) {
      await d.say('keys');
      await d.click(d.text('Testing'));
      await d.moveAside(120, 140);
      await d.addTopic('Enter', 'Party');
      await d.addTopic('Tab', 'Budget');
      await d.say('theme');
      await d.click(d.button('Theme', true));
      await d.pause(500);
      const look = () => d.topic(1).innerHTML();
      const before = await look();
      const ocean = d.app.getByRole('dialog').getByText(d.label('Ocean'), { exact: true });
      // It is at the end of a list that scrolls.
      await ocean.evaluate((item) => item.scrollIntoView({ behavior: 'smooth', block: 'center' }));
      await d.pause(600);
      await d.click(ocean);
      await d.pause(400);
      await d.click(d.button('Apply Theme'));
      await expect.poll(look).not.toBe(before);
      await d.pause(900);
      await d.say('task');
      const task = d.topic(3).locator('[test-id="topic-task-icon"]');
      await d.zoom(1.5, d.text('Logo'));
      for (let i = 0; i < 4; i += 1) {
        await d.click(task, 350);
        await d.pause(450);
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
        await d.pause(250);
        await d.click(d.app.getByRole('dialog').getByText(d.label(name), { exact: true }));
        await d.pause(200);
        await d.click(d.button('Accept'));
        await d.pause(1000);
      };
      await d.say('layout');
      await layout('Tree');
      await d.say('outline');
      await d.click(d.button('Outline'));
      await d.pause(1400);
      await d.click(d.button('Mind Map'));
      await d.pause(300);
      await d.say('present');
      await d.click(d.button('Present', true));
      await d.pause(1300);
      for (let i = 0; i < 2; i += 1) {
        await d.press('ArrowRight', '→');
        await d.pause(1300);
      }
      await expect(d.app.getByRole('toolbar', { name: d.label('Presentation') })).toContainText(
        '3 /',
      );
      await d.press('Escape', 'Esc');
    },
  },

  together: {
    setup: inEditor,
    async run(d) {
      const dialog = d.app.getByRole('dialog');
      await d.say('invite');
      await d.click(d.app.getByTestId('app-bar-share-button'));
      await d.pause(400);
      await d.click(dialog.getByRole('textbox').first());
      await d.type('noa@example.com');
      await d.click(dialog.getByRole('button', { name: d.label('Share') }));
      await expect(dialog.getByText('noa@example.com').first()).toBeVisible();
      await d.pause(900);
      await d.say('link');
      const access = dialog.getByRole('combobox', { name: d.label('General access') });
      await d.click(access);
      await d.pause(500);
      await d.click(d.app.getByRole('option', { name: d.label('Anyone with the link') }));
      await expect(access).toHaveText(d.label('Anyone with the link'));
      await d.pause(1200);
    },
  },

  open: { card: true },
};
