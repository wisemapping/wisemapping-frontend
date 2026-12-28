import { expect } from '@playwright/test';
import { freeMindFile, title } from './maps.mjs';

// What happens on screen in each chapter, as in ../chapters.mjs. A chapter that is only a card has
// its texts in captions.<locale>.json. It explains mind maps, presents WiseMapping, and then shows it.
const inEditor = (d) => d.openEditor();
const inMapsList = async (d) => {
  await d.open('/c/maps');
  await d.app.locator('tbody tr').nth(3).waitFor();
};

/** Points at some topics while the guide speaks. */
const lookAt = async (d, topics) => {
  for (const topic of topics) {
    await d.moveTo(d.text(topic), 900);
    await d.pause(900);
  }
};

export const chapters = {
  what: {
    setup: inEditor,
    async run(d) {
      await d.say('centre');
      await d.zoom(1.3, d.topic(1));
      await d.moveTo(d.topic(1), 900);
      await d.say('branch');
      await lookAt(d, ['Cities', 'Tokyo', 'Food']);
    },
  },

  study: {
    sameStep: true,
    setup: inEditor,
    async run(d) {
      await d.say('use');
      await d.zoom(1.3, d.topic(1), { dx: 60 });
      await lookAt(d, ['Nucleus', 'Genes']);
    },
  },

  project: {
    sameStep: true,
    setup: inEditor,
    async run(d) {
      await d.say('use');
      await d.zoom(1.3, d.topic(1), { dx: 60 });
      await lookAt(d, ['Newsletter', 'Students']);
    },
  },

  meeting: {
    sameStep: true,
    setup: inEditor,
    async run(d) {
      await d.say('use');
      await lookAt(d, ['New logo', 'Book the room']);
    },
  },

  solution: { card: true, sameStep: true },

  start: {
    setup: inMapsList,
    async run(d) {
      await d.say('new');
      await d.click(d.app.getByTestId('create'));
      await d.click(d.app.locator('input[name="title"]'));
      await d.type(d.word(title));
      await d.pause(400);
      await d.click(d.app.getByRole('dialog').getByRole('button', { name: d.label('Create') }));
      await d.topic(1).waitFor();
      await d.say('branch');
      await d.zoom(1.35, d.topic(1), { dx: 170 });
      await d.click(d.text(title));
      await d.moveAside(-190, 150);
      await d.addTopic('Tab', 'Design');
      await d.addTopic('Tab', 'Logo');
      await d.addTopic('Enter', 'Photos');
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
};
