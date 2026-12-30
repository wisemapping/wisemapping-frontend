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
import { expect, test } from '../fixtures';

test.describe('Signed out', () => {
  test.use({ signedIn: false });

  test.describe('Login', () => {
    test.beforeEach(async ({ app, page }) => {
      await page.goto('/c/login');
      await app.waitForPage();
    });

    test('shows the sign-in form', async ({ page }) => {
      await expect(page.locator('input[name="email"]')).toBeVisible();
      await expect(page.locator('input[name="password"]')).toBeVisible();
    });

    test('signs in and opens the maps', async ({ page }) => {
      await page.locator('input[name="email"]').fill('test@example.com');
      await page.locator('input[name="password"]').fill('password123');
      await page.locator('input[name="password"]').press('Enter');
      await expect(page).toHaveURL(/\/c\/maps/);
    });

    test('"Forgot Password?" opens the forgot-password page', async ({ page }) => {
      await page.getByText('Forgot Password ?').click();
      await expect(page).toHaveURL(/\/c\/forgot-password/);
    });
  });

  test.describe('Registration', () => {
    test.beforeEach(async ({ app, page }) => {
      await page.goto('/c/registration');
      await app.waitForPage();
    });

    const register = async (page: import('@playwright/test').Page, email: string) => {
      await page.locator('input[name="email"]').fill(email);
      await page.locator('input[name="firstname"]').fill('John');
      await page.locator('input[name="lastname"]').fill('Doe');
      await page.locator('input[name="password"]').fill('password123');
      await page.locator('input[name="password"]').press('Enter');
    };

    test('shows the registration form', async ({ page }) => {
      await expect(page.locator('input[name="email"]')).toBeVisible();
    });

    test('a valid registration opens registration-success', async ({ page }) => {
      await register(page, 'newuser@example.com');
      await expect(page).toHaveURL(/\/c\/registration-success/);
    });

    test('a failed registration says so', async ({ page }) => {
      // The mock client refuses error@example.com.
      await register(page, 'error@example.com');
      await expect(page.getByText('Registration Failed')).toBeVisible();
    });
  });

  test('an account registered from the WiseMapping app ends in the app', async ({ page }) => {
    // What its Sign Up opens: the registration, and then the page that gives it the session.
    const appLogin = `/c/app-login?state=${'s'.repeat(22)}&key=${'k'.repeat(87)}`;
    await page.goto(`/c/login?redirect=${encodeURIComponent(appLogin)}`);
    await page.getByRole('link', { name: 'Sign Up' }).click();
    await page.locator('input[name="email"]').fill('newuser@example.com');
    await page.locator('input[name="firstname"]').fill('John');
    await page.locator('input[name="lastname"]').fill('Doe');
    await page.locator('input[name="password"]').fill('password123');
    await page.locator('input[name="password"]').press('Enter');
    await expect(page.getByText('Registration Successful!')).toBeVisible();

    // The link of the email knows nothing of the app.
    await page.goto('/c/activation?code=1234567890');
    await page.getByRole('button', { name: 'Sign In' }).click();
    await page.locator('input[name="email"]').fill('test@example.com');
    await page.locator('input[name="password"]').fill('password123');
    await page.locator('input[name="password"]').press('Enter');
    await expect(page.getByRole('button', { name: 'Continue in the app' })).toBeVisible();
  });

  test.describe('Registration success', () => {
    test.beforeEach(async ({ app, page }) => {
      await page.goto('/c/registration-success');
      await app.waitForPage();
    });

    test('tells the user to activate the account', async ({ page }) => {
      await expect(page.getByText('Registration Successful!')).toBeVisible();
      await expect(page.getByText("We've sent an activation email to your inbox")).toBeVisible();
      await expect(
        page.getByText('Please check your email and click on the activation link'),
      ).toBeVisible();
      await expect(
        page.getByText("If you don't see the email, please check your spam folder"),
      ).toBeVisible();
      await expect(page.getByText('Already activated your account?')).toBeVisible();
      await expect(page).toHaveTitle(/Success/);
    });

    test('Sign In opens the login page', async ({ page }) => {
      await page.getByRole('button', { name: 'Sign In' }).click();
      await expect(page).toHaveURL(/\/c\/login/);
    });
  });

  test.describe('Forgot password', () => {
    test('sends the reset email and says so', async ({ app, page }) => {
      await page.goto('/c/forgot-password');
      await app.waitForPage();
      await page.locator('input[name="email"]').fill('test@example.com');
      await page.locator('input[name="email"]').press('Enter');
      await expect(page).toHaveURL(/\/c\/forgot-password-success/);
      await expect(page.getByText('Check your email.')).toBeVisible();
    });

    test('the success page links back to sign in', async ({ app, page }) => {
      await page.goto('/c/forgot-password-success');
      await app.waitForPage();
      await expect(page.getByText('Check your email.')).toBeVisible();
      await page.getByText('Sign In').click();
      await expect(page).toHaveURL(/\/c\/login/);
    });
  });

  test.describe('Reset password', () => {
    test('without a token, the link is invalid', async ({ app, page }) => {
      await page.goto('/c/reset-password');
      await app.waitForPage();
      await expect(page.locator('input[type="password"]')).toHaveCount(0);
    });

    test('with a token, asks for the new password', async ({ app, page }) => {
      await page.goto('/c/reset-password?token=test-token');
      await app.waitForPage();
      await expect(page.locator('input[type="password"]').first()).toBeVisible();
    });
  });

  test.describe('Activation', () => {
    test('an invalid code fails, and offers only Sign In', async ({ app, page }) => {
      // The mock client refuses the code 999999999.
      await page.goto('/c/activation?code=999999999');
      await app.waitForPage();
      await expect(page.getByText('Activation Failed')).toBeVisible();
      await expect(page.getByText('Invalid activation code')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Sign Up' })).toHaveCount(0);
      await page.getByRole('button', { name: 'Sign In' }).click();
      await expect(page).toHaveURL(/\/c\/login/);
    });

    test('a valid code activates the account', async ({ app, page }) => {
      await page.goto('/c/activation?code=1234567890');
      await app.waitForPage();
      await expect(page.getByText('Account Activated Successfully')).toBeVisible();
      await expect(page.getByText('Your account has been activated')).toBeVisible();
      await expect(
        page.getByText('You can now sign in and start creating mind maps'),
      ).toBeVisible();
      await page.getByRole('button', { name: 'Sign In' }).click();
      await expect(page).toHaveURL(/\/c\/login/);
    });

    test('no code fails without asking the server', async ({ app, page }) => {
      await page.goto('/c/activation');
      await app.waitForPage();
      await expect(page.getByText('Activation Failed')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Sign In' })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Sign Up' })).toHaveCount(0);
    });
  });

  test('a denied OAuth sign-in returns to the login page', async ({ page }) => {
    await page.goto('/c/oauth-callback?error=access_denied');
    await expect(page).toHaveURL(/\/c\/login/);
  });
});

test.describe('OAuth callback', () => {
  for (const path of ['/c/oauth-callback', '/c/registration-google', '/c/registration-facebook']) {
    test(`${path} without a code or token says so`, async ({ app, page }) => {
      await page.goto(path);
      await app.waitForPage();
      await expect(
        page.getByText('The sign-in response did not include a code or a token.'),
      ).toBeVisible();
    });
  }
});
