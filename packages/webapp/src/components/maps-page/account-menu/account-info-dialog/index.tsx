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

import React, { useCallback, use, useMemo } from 'react';
import { FormattedMessage, defineMessages, useIntl } from 'react-intl';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ErrorInfo } from '../../../../classes/client';
import AsyncButton from '../../../form/async-button';
import Input from '../../../form/input';
import BaseDialog from '../../action-dispatcher/base-dialog';
import Alert from '@mui/material/Alert';
import AlertTitle from '@mui/material/AlertTitle';
import FormControl from '@mui/material/FormControl';
import Button from '@mui/material/Button';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Divider from '@mui/material/Divider';
import Tab from '@mui/material/Tab';
import TabContext from '@mui/lab/TabContext';
import TabList from '@mui/lab/TabList';
import TabPanel from '@mui/lab/TabPanel';
import Select, { SelectChangeEvent } from '@mui/material/Select';
import MenuItem from '@mui/material/MenuItem';
import InputLabel from '@mui/material/InputLabel';
import DeleteForeverIcon from '@mui/icons-material/DeleteForever';
import PersonIcon from '@mui/icons-material/Person';
import SettingsIcon from '@mui/icons-material/Settings';
import LanguageIcon from '@mui/icons-material/Language';
import LockIcon from '@mui/icons-material/Lock';
import { useFetchAccount } from '../../../../classes/middleware';
import { ClientContext } from '../../../../classes/provider/client-context';
import AppI18n, { LocaleCode, Locales } from '../../../../classes/app-i18n';
import AccountDeletedDialog from '../account-deleted-dialog';
import { DeleteAccountButton } from './styled';

type AccountInfoDialogProps = {
  onClose: () => void;
};

type AccountInfoModel = {
  email: string;
  firstname: string;
  lastname: string;
};

type ChangePasswordModel = {
  password: string;
  retryPassword: string;
};

const defaultModel: AccountInfoModel = { firstname: '', lastname: '', email: '' };
const defaultPasswordModel: ChangePasswordModel = { password: '', retryPassword: '' };

// The phrase the user types to confirm deleting the account. The form submit and the
// confirm button both check it, and the instruction, the field label and the error show it
// through {challengePhrase}: every locale translates it once, so what is shown is what is checked.
const messages = defineMessages({
  deleteChallenge: { id: 'account.delete-challenge', defaultMessage: 'DELETE MY ACCOUNT' },
});

const AccountInfoDialog = ({ onClose }: AccountInfoDialogProps): React.ReactElement => {
  const client = use(ClientContext);
  const queryClient = useQueryClient();
  const [showDeleteDialog, setShowDeleteDialog] = React.useState<boolean>(false);
  const [deleteConfirmationText, setDeleteConfirmationText] = React.useState<string>('');
  const [activeTab, setActiveTab] = React.useState<string>('1');
  const account = useFetchAccount();
  const [selectedLanguage, setSelectedLanguage] = React.useState<LocaleCode>(
    (account?.locale?.code || AppI18n.getUserLocale(account?.locale).code) as LocaleCode,
  );

  const [model, setModel] = React.useState<AccountInfoModel>(defaultModel);
  const [passwordModel, setPasswordModel] =
    React.useState<ChangePasswordModel>(defaultPasswordModel);
  const [error, setError] = React.useState<ErrorInfo>();
  const intl = useIntl();
  const deleteChallenge = intl.formatMessage(messages.deleteChallenge);

  const mutationChangeName = useMutation<void, ErrorInfo, AccountInfoModel>({
    mutationFn: (model: AccountInfoModel) => {
      return client.updateAccountInfo(model.firstname, model.lastname);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['account'] });
      onClose();
    },
    onError: (error) => {
      setError(error);
    },
  });

  const mutationRemove = useMutation<void, ErrorInfo, void>({
    mutationFn: () => {
      return client.deleteAccount();
    },
    onError: (error) => {
      setError(error);
    },
  });

  const isDeleting = mutationRemove.isPending;

  const mutationChangeLanguage = useMutation<void, ErrorInfo, LocaleCode>({
    mutationFn: (locale: LocaleCode) => {
      return client.updateAccountLanguage(locale);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['account'] });
      // Reload the page to apply the new language
      window.location.reload();
    },
    onError: (error) => {
      setError(error);
    },
  });

  const mutationChangePassword = useMutation<void, ErrorInfo, ChangePasswordModel>({
    mutationFn: (model: ChangePasswordModel) => {
      return client.updateAccountPassword(model.password);
    },
    onSuccess: () => {
      setPasswordModel(defaultPasswordModel);
      setError(undefined);
      onClose();
    },
    onError: (error) => {
      setError(error);
    },
  });

  // The form starts from each account fetched. Adjusted while rendering, not in an effect, so the
  // form never shows a frame with the previous account's values.
  const [seenAccount, setSeenAccount] = React.useState<typeof account>(undefined);
  if (account !== seenAccount) {
    setSeenAccount(account);
    if (account) {
      setModel({
        email: account.email,
        lastname: account.lastname,
        firstname: account.firstname,
      });
      // Set the current language from account or default
      setSelectedLanguage((account.locale ?? AppI18n.getDefaultLocale()).code);
    }
  }

  const handleOnClose = (): void => {
    onClose();
    setModel(defaultModel);
    setError(undefined);
    setShowDeleteDialog(false);
    setDeleteConfirmationText('');
    setActiveTab('1');
  };

  const handleTabChange = (_event: React.SyntheticEvent, newValue: string) => {
    setActiveTab(newValue);
    // Reset delete confirmation when switching tabs
    if (newValue === '1') {
      setShowDeleteDialog(false);
      setDeleteConfirmationText('');
    }
  };

  const { mutate: changeLanguage, isPending: isChangingLanguage } = mutationChangeLanguage;
  const handleLanguageChange = useCallback(
    (event: SelectChangeEvent) => {
      const newLanguage = event.target.value as LocaleCode;
      setSelectedLanguage(newLanguage);
      changeLanguage(newLanguage);
    },
    [changeLanguage],
  );

  const handleOnSubmit = (event: React.FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    if (activeTab === '3') {
      // Password change tab
      if (!passwordModel.password || passwordModel.password.trim() === '') {
        setError({
          msg: intl.formatMessage({
            id: 'changepwd.password-required',
            defaultMessage: 'Password cannot be empty.',
          }),
        });
        return;
      }
      if (passwordModel.password.length < 8) {
        setError({
          msg: intl.formatMessage({
            id: 'changepwd.password-min-length',
            defaultMessage: 'Password must be at least 8 characters long.',
          }),
        });
        return;
      }
      if (passwordModel.password.length > 39) {
        setError({
          msg: intl.formatMessage({
            id: 'changepwd.password-max-length',
            defaultMessage: 'Password cannot be longer than 39 characters.',
          }),
        });
        return;
      }
      if (passwordModel.password !== passwordModel.retryPassword) {
        setError({
          msg: intl.formatMessage({
            id: 'changepwd.password-match',
            defaultMessage: 'Password do not match. Please, try again.',
          }),
        });
        return;
      }
      mutationChangePassword.mutate(passwordModel);
    } else if (showDeleteDialog) {
      handleDeleteAccountSubmit();
    } else {
      mutationChangeName.mutate(model);
    }
  };

  // The field handlers are stable, so that a key re-renders only the field typed in (see Input).
  const handleOnChange = useCallback((event: React.ChangeEvent<HTMLInputElement>): void => {
    event.preventDefault();

    const name = event.target.name;
    const value = event.target.value;
    setModel((current) => ({ ...current, [name as keyof AccountInfoModel]: value }));
  }, []);

  const handlePasswordChange = useCallback((event: React.ChangeEvent<HTMLInputElement>): void => {
    event.preventDefault();

    const name = event.target.name;
    const value = event.target.value;
    setPasswordModel((current) => ({ ...current, [name as keyof ChangePasswordModel]: value }));
  }, []);

  const handleDeleteAccountClick = () => {
    setShowDeleteDialog(true);
    setError(undefined);
  };

  const handleCancelDelete = () => {
    setShowDeleteDialog(false);
    setDeleteConfirmationText('');
    setError(undefined);
  };

  const handleDeleteConfirmationChange = useCallback(
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setDeleteConfirmationText(event.target.value);
      setError((current) => (current?.msg?.includes(deleteChallenge) ? undefined : current));
    },
    [deleteChallenge],
  );

  const handleDeleteAccountSubmit = () => {
    // Enter in the field submits the form too, whatever its buttons show.
    if (isDeleting) {
      return;
    }
    if (deleteConfirmationText === deleteChallenge) {
      setError(undefined);
      mutationRemove.mutate();
    } else {
      setError({
        msg: intl.formatMessage(
          {
            id: 'account.delete-challenge-error',
            defaultMessage: 'Please type "{challengePhrase}" to confirm account deletion.',
          },
          { challengePhrase: deleteChallenge },
        ),
      });
    }
  };

  // The language select does not take part in typing: it is not re-rendered on every key of the
  // confirmation field (in development a re-rendered FormControl updates itself from an effect,
  // and characters typed in one burst add up to React's nested-update limit).
  const languageSelect = useMemo(
    () => (
      <FormControl fullWidth sx={{ mb: 2 }}>
        <InputLabel>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <LanguageIcon />
            <FormattedMessage id="language.change" defaultMessage="Change Language" />
          </Box>
        </InputLabel>
        <Select
          value={selectedLanguage}
          onChange={handleLanguageChange}
          label={
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <LanguageIcon />
              <FormattedMessage id="language.change" defaultMessage="Change Language" />
            </Box>
          }
          disabled={isChangingLanguage}
        >
          {Object.values(Locales).map((locale) => (
            <MenuItem key={locale.code} value={locale.code}>
              {locale.label}
            </MenuItem>
          ))}
        </Select>
      </FormControl>
    ),
    [selectedLanguage, handleLanguageChange, isChangingLanguage],
  );

  const getSubmitButtonText = () => {
    if (showDeleteDialog) {
      return intl.formatMessage({
        id: 'account.delete-confirm',
        defaultMessage: 'Delete Account',
      });
    }
    return intl.formatMessage({
      id: 'accountinfo.button',
      defaultMessage: 'Save Changes',
    });
  };

  const shouldShowSubmitButton = () => {
    return activeTab === '1' || activeTab === '3' || (activeTab === '2' && showDeleteDialog);
  };

  // It stays until the login page takes the place of this one.
  if (mutationRemove.isSuccess) {
    return <AccountDeletedDialog />;
  }

  return (
    <BaseDialog
      onClose={handleOnClose}
      onSubmit={shouldShowSubmitButton() ? handleOnSubmit : undefined}
      error={error}
      title={intl.formatMessage({ id: 'accountinfo.title', defaultMessage: 'Account Settings' })}
      submitButton={shouldShowSubmitButton() ? getSubmitButtonText() : undefined}
      maxWidth="md"
      isLoading={isDeleting}
    >
      <TabContext value={activeTab}>
        <Box sx={{ borderBottom: 1, borderColor: 'divider', mb: 2 }}>
          <TabList
            onChange={handleTabChange}
            aria-label={intl.formatMessage({
              id: 'accountinfo.tabs',
              defaultMessage: 'Account settings sections',
            })}
          >
            <Tab
              icon={<PersonIcon />}
              iconPosition="start"
              label={intl.formatMessage({
                id: 'accountinfo.personal-info',
                defaultMessage: 'Personal Info',
              })}
              value="1"
            />
            <Tab
              icon={<SettingsIcon />}
              iconPosition="start"
              label={intl.formatMessage({
                id: 'accountinfo.account-settings',
                defaultMessage: 'Account Settings',
              })}
              value="2"
            />
            {account?.authenticationType === 'DATABASE' && (
              <Tab
                icon={<LockIcon />}
                iconPosition="start"
                label={intl.formatMessage({
                  id: 'menu.change-password',
                  defaultMessage: 'Change Password',
                })}
                value="3"
              />
            )}
          </TabList>
        </Box>

        <TabPanel value="1" sx={{ px: 0 }}>
          <FormControl fullWidth={true}>
            <Box sx={{ mb: 2 }}>
              <Typography
                variant="subtitle1"
                sx={{ mb: 2, color: 'primary.main', fontWeight: 600 }}
              >
                <FormattedMessage
                  id="accountinfo.personal-details"
                  defaultMessage="Personal Details"
                />
              </Typography>

              {account?.authenticationType === 'DATABASE' && (
                <Input
                  name="email"
                  type="text"
                  disabled={true}
                  label={intl.formatMessage({ id: 'accountinfo.email', defaultMessage: 'Email' })}
                  value={model.email}
                  onChange={handleOnChange}
                  error={error}
                  fullWidth={true}
                />
              )}

              <Input
                name="firstname"
                type="text"
                label={intl.formatMessage({
                  id: 'accountinfo.firstname',
                  defaultMessage: 'First Name',
                })}
                value={model.firstname}
                onChange={handleOnChange}
                required={true}
                fullWidth={true}
              />

              <Input
                name="lastname"
                type="text"
                label={intl.formatMessage({
                  id: 'accountinfo.lastname',
                  defaultMessage: 'Last Name',
                })}
                value={model.lastname}
                onChange={handleOnChange}
                required={true}
                fullWidth={true}
              />
            </Box>
          </FormControl>
        </TabPanel>

        <TabPanel value="2" sx={{ px: 0 }}>
          <FormControl fullWidth={true}>
            <Box sx={{ mb: 2 }}>
              {/* Language Selection */}
              <Box sx={{ mb: 4 }}>{languageSelect}</Box>

              <Divider sx={{ mb: 4 }} />

              {!showDeleteDialog ? (
                <Box>
                  <Alert severity="error" sx={{ mb: 3 }}>
                    <AlertTitle>
                      <FormattedMessage
                        id="account.delete-warning-title"
                        defaultMessage="Delete Account"
                      />
                    </AlertTitle>
                    <Typography variant="body2" sx={{ mb: 2 }}>
                      <FormattedMessage
                        id="account.delete-warning-description"
                        defaultMessage="Once you delete your account, there is no going back. Please be certain."
                      />
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600, mb: 1 }}>
                      <FormattedMessage
                        id="account.delete-warning-consequences"
                        defaultMessage="This will permanently delete:"
                      />
                    </Typography>
                    <Box component="ul" sx={{ pl: 2, m: 0 }}>
                      <Typography component="li" variant="body2">
                        <FormattedMessage
                          id="account.delete-warning-mindmaps"
                          defaultMessage="All your mindmaps and their content"
                        />
                      </Typography>
                      <Typography component="li" variant="body2">
                        <FormattedMessage
                          id="account.delete-warning-data"
                          defaultMessage="All your personal data and account information"
                        />
                      </Typography>
                      <Typography component="li" variant="body2">
                        <FormattedMessage
                          id="account.delete-warning-collaborations"
                          defaultMessage="All shared mindmaps and collaborations"
                        />
                      </Typography>
                      <Typography component="li" variant="body2">
                        <FormattedMessage
                          id="account.delete-warning-history"
                          defaultMessage="All account history and activity logs"
                        />
                      </Typography>
                    </Box>
                  </Alert>

                  <DeleteAccountButton
                    variant="outlined"
                    color="error"
                    startIcon={<DeleteForeverIcon />}
                    onClick={handleDeleteAccountClick}
                  >
                    <FormattedMessage
                      id="accountinfo.deleteaccount"
                      defaultMessage="Delete Account"
                    />
                  </DeleteAccountButton>
                </Box>
              ) : (
                <Box>
                  <Alert severity="error" sx={{ mb: 3 }}>
                    <AlertTitle>
                      <FormattedMessage
                        id="account.delete-confirmation-title"
                        defaultMessage="Are you absolutely sure?"
                      />
                    </AlertTitle>
                    <Typography variant="body2" sx={{ mb: 2 }}>
                      <FormattedMessage
                        id="account.delete-confirmation-warning"
                        defaultMessage="This action cannot be undone. This will permanently delete your account and remove all data from our servers."
                      />
                    </Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                      <FormattedMessage
                        id="account.delete-confirmation-instruction"
                        defaultMessage="Please type {challengePhrase} to confirm:"
                        values={{ challengePhrase: deleteChallenge }}
                      />
                    </Typography>
                  </Alert>

                  <Input
                    name="deleteConfirmation"
                    type="text"
                    label={intl.formatMessage(
                      {
                        id: 'account.delete-confirmation-label',
                        defaultMessage: 'Type "{challengePhrase}" to confirm',
                      },
                      { challengePhrase: deleteChallenge },
                    )}
                    value={deleteConfirmationText}
                    onChange={handleDeleteConfirmationChange}
                    error={error}
                    fullWidth={true}
                    required={true}
                  />

                  <Box sx={{ mt: 2, display: 'flex', gap: 2 }}>
                    <Button
                      variant="outlined"
                      onClick={handleCancelDelete}
                      disabled={isDeleting}
                      sx={{ flex: 1 }}
                    >
                      <FormattedMessage id="action.cancel-button" defaultMessage="Cancel" />
                    </Button>
                    <AsyncButton
                      variant="contained"
                      color="error"
                      disabled={deleteConfirmationText !== deleteChallenge}
                      isLoading={isDeleting}
                      loadingText={intl.formatMessage({
                        id: 'common.wait',
                        defaultMessage: 'Please wait ...',
                      })}
                      onClick={handleDeleteAccountSubmit}
                      sx={{ flex: 1 }}
                    >
                      <FormattedMessage
                        id="account.delete-confirm"
                        defaultMessage="Delete Account"
                      />
                    </AsyncButton>
                  </Box>
                </Box>
              )}
            </Box>
          </FormControl>
        </TabPanel>

        {account?.authenticationType === 'DATABASE' && (
          <TabPanel value="3" sx={{ px: 0 }}>
            <FormControl fullWidth={true}>
              <Box sx={{ mb: 2 }}>
                <Typography
                  variant="subtitle1"
                  sx={{ mb: 2, color: 'primary.main', fontWeight: 600 }}
                >
                  <FormattedMessage id="changepwd.title" defaultMessage="Change Password" />
                </Typography>
                <Typography variant="body2" sx={{ mb: 3, color: 'text.secondary' }}>
                  <FormattedMessage
                    id="changepwd.description"
                    defaultMessage="Please, provide the new password for your account."
                  />
                </Typography>

                <Input
                  name="password"
                  type="password"
                  label={intl.formatMessage({
                    id: 'changepwd.password',
                    defaultMessage: 'Password',
                  })}
                  value={passwordModel.password}
                  onChange={handlePasswordChange}
                  error={error}
                  required={true}
                  fullWidth={true}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={39}
                />

                <Input
                  name="retryPassword"
                  type="password"
                  label={intl.formatMessage({
                    id: 'changepwd.confirm-password',
                    defaultMessage: 'Confirm Password',
                  })}
                  value={passwordModel.retryPassword}
                  onChange={handlePasswordChange}
                  required={true}
                  fullWidth={true}
                  autoComplete="new-password"
                  maxLength={39}
                />
              </Box>
            </FormControl>
          </TabPanel>
        )}
      </TabContext>
    </BaseDialog>
  );
};
export default AccountInfoDialog;
