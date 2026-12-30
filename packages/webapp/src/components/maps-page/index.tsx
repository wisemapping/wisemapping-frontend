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
import React, { ErrorInfo, ReactElement, use, useEffect, useMemo } from 'react';
import Toolbar from '@mui/material/Toolbar';
import {
  CopilotButtonWrapper,
  DesktopDrawer,
  DesktopDrawerToggle,
  HelpButtonBox,
  MobileDrawer,
  MobileDrawerToggle,
  PageAppBar,
  PageContent,
  PageRoot,
  RightButtonGroup,
  ToolbarButton,
  ToolbarSpacer,
} from './styled';
import { MapsList } from './maps-list';
import { createIntl, FormattedMessage, IntlProvider } from 'react-intl';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Label } from '../../classes/client';
import ActionDispatcher from './action-dispatcher';
import { ActionType } from './action-chooser';
import AccountMenu from './account-menu';
import HelpMenu from './help-menu';
import LanguageMenu from './language-menu';
import ThemeToggleButton from '../common/theme-toggle-button';
import AppI18n, { Locales } from '../../classes/app-i18n';
import { useLocaleMessages } from '../../classes/app-i18n/messages';
import { useFetchAccount } from '../../classes/middleware';

import MenuIcon from '@mui/icons-material/Menu';
import ArrowRight from '@mui/icons-material/NavigateNext';
import ArrowLeft from '@mui/icons-material/NavigateBefore';

import AddCircleTwoTone from '@mui/icons-material/AddCircleTwoTone';
import CloudUploadTwoTone from '@mui/icons-material/CloudUploadTwoTone';
import LabelTwoTone from '@mui/icons-material/LabelTwoTone';
import PersonOutlineTwoTone from '@mui/icons-material/PersonOutlineTwoTone';
import PublicTwoTone from '@mui/icons-material/PublicTwoTone';
import ScatterPlotTwoTone from '@mui/icons-material/ScatterPlotTwoTone';
import ShareTwoTone from '@mui/icons-material/ShareTwoTone';
import StarTwoTone from '@mui/icons-material/StarTwoTone';
import SmartToyTwoTone from '@mui/icons-material/SmartToyTwoTone';
import Tooltip from '@mui/material/Tooltip';
import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogContentText from '@mui/material/DialogContentText';
import DialogTitle from '@mui/material/DialogTitle';

import LabelDeleteConfirm from './maps-list/label-delete-confirm';
import DrawerNav, { ToolbarButtonInfo } from './drawer-nav';
import { trackMindmapListAction, trackPageView } from '../../utils/analytics';
import { ClientContext } from '../../classes/provider/client-context';
import { SEOHead } from '../seo';
import { readStorage, writeStorage } from '../../utils/storage';
import { isTourPending, markTourDone, requestTours } from '../../classes/guided-tour';
import MapsTour from './maps-tour';

const CHATGPT_COPILOT_URL =
  'https://chatgpt.com/g/g-6908d77ed7988191bb7a62f29fcf0177-mind-map-copilot';

/**
 * The ChatGPT copilot is deprecated, until its replacement (an MCP integration) is out: its
 * button stays, disabled, and says why. Set to true to offer it again.
 */
const COPILOT_AVAILABLE = false;

export type Filter = GenericFilter | LabelFilter;

export interface GenericFilter {
  type: 'public' | 'all' | 'starred' | 'shared' | 'label' | 'owned';
}

export interface LabelFilter {
  type: 'label';
  label: Label;
}

const MapsPage = (): ReactElement => {
  const [filter, setFilter] = React.useState<Filter>({ type: 'all' });
  const client = use(ClientContext);
  const queryClient = useQueryClient();
  const [activeDialog, setActiveDialog] = React.useState<ActionType | undefined>(undefined);
  const [mindMapCopilotDialogOpen, setMindMapCopilotDialogOpen] = React.useState(false);
  const [labelToDelete, setLabelToDelete] = React.useState<number>();
  const [mobileDrawerOpen, setMobileDrawerOpen] = React.useState(false);
  const [desktopDrawerOpen, setDesktopDrawerOpen] = React.useState(
    // Until it is chosen, open where there is room for it.
    () =>
      (readStorage('desktopDrawerOpen') ??
        String(window.matchMedia?.('(min-width: 1200px)').matches)) === 'true',
  );

  // Get theme-appropriate icon color - match text color
  const getIconColor = () => {
    return undefined; // Use default which matches text color
  };

  const handleMobileDrawerToggle = () => {
    setMobileDrawerOpen(!mobileDrawerOpen);
  };

  const handleDesktopDrawerToggle = () => {
    writeStorage('desktopDrawerOpen', String(!desktopDrawerOpen));
    setDesktopDrawerOpen(!desktopDrawerOpen);
  };

  const handleMindMapCopilotDialogOpen = () => {
    trackMindmapListAction('ai_copilot_dialog_open', 'mindmap_list_ai');
    setMindMapCopilotDialogOpen(true);
  };

  const handleMindMapCopilotDialogClose = () => {
    setMindMapCopilotDialogOpen(false);
  };

  const handleMindMapCopilotDialogContinue = () => {
    trackMindmapListAction('ai_copilot_open', 'mindmap_list_ai');
    setMindMapCopilotDialogOpen(false);
    window.open(CHATGPT_COPILOT_URL, '_blank', 'noopener,noreferrer');
  };
  const account = useFetchAccount();
  // Undefined until the user finishes or closes the tour, or asks for it again (the help menu).
  const [tourOpen, setTourOpen] = React.useState<boolean>();
  const showTour = tourOpen ?? isTourPending('maps', account);
  const handleTourEnd = () => {
    markTourDone('maps');
    setTourOpen(false);
  };
  const handleTourRequest = () => {
    requestTours();
    setTourOpen(true);
  };
  // Reload based on user preference ...
  const userLocale = AppI18n.getUserLocale(account?.locale);

  const intlLocale = useLocaleMessages(userLocale.code);
  // One per locale: a new one on every render re-ran the effects that depend on it.
  const intl = useMemo(
    () =>
      createIntl({
        locale: intlLocale.locale,
        defaultLocale: Locales.EN.code,
        messages: intlLocale.messages,
      }),
    [intlLocale],
  );

  useEffect(() => {
    document.title = intl.formatMessage({
      id: 'maps.page-title',
      defaultMessage: 'My Maps | WiseMapping',
    });
  }, [intl]);

  // Once per visit: a language change retitles the page but is not a new page view.
  useEffect(() => {
    window.scrollTo(0, 0);
    trackPageView(window.location.pathname, 'Maps List');
  }, []);

  const mutation = useMutation({
    mutationFn: (id: number) => client.deleteLabel(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['labels'] });
      queryClient.invalidateQueries({ queryKey: ['maps'] });
    },
    onError: (error) => {
      console.error(`Unexpected error ${error}`);
    },
  });

  const handleMenuClick = (filter: Filter) => {
    queryClient.invalidateQueries({ queryKey: ['maps'] });
    setFilter(filter);
    if (mobileDrawerOpen) {
      setMobileDrawerOpen(false);
    }
  };

  const handleLabelDelete = (id: number) => {
    mutation.mutate(id);
  };

  const { data } = useQuery<unknown, ErrorInfo, Label[]>({
    queryKey: ['labels'],
    queryFn: () => client.fetchLabels(),
  });

  const labels: Label[] = data ? data : [];
  const filterButtons: ToolbarButtonInfo[] = [
    {
      filter: { type: 'all' },
      label: intl.formatMessage({ id: 'maps.nav-all', defaultMessage: 'All' }),
      icon: (
        <ScatterPlotTwoTone
          htmlColor={getIconColor()}
          color={getIconColor() ? undefined : 'secondary'}
        />
      ),
    },
    {
      filter: { type: 'owned' },
      label: intl.formatMessage({ id: 'maps.nav-onwned', defaultMessage: 'My Maps' }),
      icon: (
        <PersonOutlineTwoTone
          htmlColor={getIconColor()}
          color={getIconColor() ? undefined : 'secondary'}
        />
      ),
    },
    {
      filter: { type: 'starred' },
      label: intl.formatMessage({ id: 'maps.nav-starred', defaultMessage: 'Starred' }),
      icon: (
        <StarTwoTone htmlColor={getIconColor()} color={getIconColor() ? undefined : 'secondary'} />
      ),
    },
    {
      filter: { type: 'shared' },
      label: intl.formatMessage({ id: 'maps.nav-shared', defaultMessage: 'Shared with me' }),
      icon: (
        <ShareTwoTone htmlColor={getIconColor()} color={getIconColor() ? undefined : 'secondary'} />
      ),
    },
    {
      filter: { type: 'public' },
      label: intl.formatMessage({ id: 'maps.nav-public', defaultMessage: 'Public' }),
      icon: (
        <PublicTwoTone
          htmlColor={getIconColor()}
          color={getIconColor() ? undefined : 'secondary'}
        />
      ),
    },
  ];

  labels.forEach((l) =>
    filterButtons.push({
      filter: { type: 'label', label: l },
      label: l.title,
      icon: <LabelTwoTone sx={{ color: l.color ? l.color : 'inherit' }} />,
    }),
  );

  const listTitle =
    filter.type === 'all'
      ? intl.formatMessage({ id: 'maps-tour.list.title', defaultMessage: 'Your maps' })
      : (filterButtons.find(
          (entry) =>
            entry.filter.type === filter.type &&
            (!('label' in entry.filter) ||
              !('label' in filter) ||
              entry.filter.label.id === filter.label.id),
        )?.label ?? '');

  const drawerItemsList = (
    <DrawerNav
      account={account}
      drawerOpen={desktopDrawerOpen || mobileDrawerOpen}
      filterButtons={filterButtons}
      activeFilter={filter}
      onFilterClick={handleMenuClick}
      onLabelDelete={setLabelToDelete}
    />
  );

  const container = document !== undefined ? () => document.body : undefined;
  const label: Label | undefined = labels.find((l) => l.id === labelToDelete);
  return (
    <IntlProvider
      locale={intlLocale.locale}
      defaultLocale={Locales.EN.code}
      messages={intlLocale.messages}
    >
      <SEOHead
        title={intl.formatMessage({
          id: 'seo.maps.title',
          defaultMessage: 'My Maps | WiseMapping',
        })}
        description={intl.formatMessage({
          id: 'seo.maps.description',
          defaultMessage:
            'Access and manage your mind maps in WiseMapping. Create, edit, share, and collaborate on your visual thinking projects. Organize your ideas with our powerful mind mapping tool.',
        })}
        keywords="my maps, mind maps, visual thinking, collaboration, organize ideas, brainstorming, project management"
        canonicalUrl="/c/maps/"
        ogType="website"
        structuredData={{
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          name: 'My Maps - WiseMapping',
          description:
            'Access and manage your mind maps in WiseMapping. Create, edit, share, and collaborate on your visual thinking projects.',
          url: 'https://www.wisemapping.com/c/maps/',
          mainEntity: {
            '@type': 'WebApplication',
            name: 'WiseMapping',
            applicationCategory: 'ProductivityApplication',
            operatingSystem: 'Web Browser',
          },
        }}
      />
      <PageRoot>
        <PageAppBar position="fixed" expanded={desktopDrawerOpen} variant="outlined" elevation={0}>
          <Toolbar role="banner">
            <MobileDrawerToggle
              aria-label={intl.formatMessage({
                id: 'common.open-drawer',
                defaultMessage: 'Open drawer',
              })}
              edge="start"
              onClick={handleMobileDrawerToggle}
              id="open-main-drawer"
            >
              <MenuIcon />
            </MobileDrawerToggle>
            <DesktopDrawerToggle
              aria-label={intl.formatMessage({
                id: 'common.open-drawer',
                defaultMessage: 'Open drawer',
              })}
              edge="start"
              onClick={handleDesktopDrawerToggle}
              id="open-desktop-drawer"
            >
              {!desktopDrawerOpen && <ArrowRight />}
              {desktopDrawerOpen && <ArrowLeft />}
            </DesktopDrawerToggle>
            <Tooltip
              arrow={true}
              title={intl.formatMessage({
                id: 'maps.create-tooltip',
                defaultMessage: 'Create a new mindmap',
              })}
            >
              <ToolbarButton
                color="primary"
                data-testid="create"
                size="medium"
                variant="contained"
                type="button"
                disableElevation={true}
                startIcon={<AddCircleTwoTone />}
                onClick={() => setActiveDialog('create')}
              >
                <span className="message">
                  <FormattedMessage id="action.new" defaultMessage="New map" />
                </span>
              </ToolbarButton>
            </Tooltip>

            <Tooltip
              arrow={true}
              title={intl.formatMessage({
                id: 'maps.import-desc',
                defaultMessage: 'Import from other tools',
              })}
            >
              <ToolbarButton
                color="primary"
                size="medium"
                variant="outlined"
                type="button"
                disableElevation={true}
                startIcon={<CloudUploadTwoTone />}
                data-testid="import"
                onClick={() => setActiveDialog('import')}
              >
                <span className="message">
                  <FormattedMessage id="action.import" defaultMessage="Import" />
                </span>
              </ToolbarButton>
            </Tooltip>

            <Tooltip
              arrow={true}
              title={
                COPILOT_AVAILABLE
                  ? intl.formatMessage({
                      id: 'maps.copilot-tooltip',
                      defaultMessage: 'Start a mindmap with ChatGPT-powered AI Copilot',
                    })
                  : intl.formatMessage({
                      id: 'maps.copilot-deprecated',
                      defaultMessage:
                        'AI Copilot for ChatGPT has been deprecated. We are working on its replacement, an MCP integration to create maps from your AI assistant, coming soon.',
                    })
              }
            >
              {/* A disabled button gets no pointer events: the tooltip listens on its wrapper. */}
              <CopilotButtonWrapper data-testid="copilot-button">
                <ToolbarButton
                  color="primary"
                  size="medium"
                  variant="outlined"
                  type="button"
                  disableElevation={true}
                  disabled={!COPILOT_AVAILABLE}
                  startIcon={<SmartToyTwoTone />}
                  onClick={handleMindMapCopilotDialogOpen}
                >
                  <span className="message">
                    <FormattedMessage id="maps.copilot-button" defaultMessage="AI Copilot" />
                  </span>
                </ToolbarButton>
              </CopilotButtonWrapper>
            </Tooltip>
            <ActionDispatcher
              action={activeDialog}
              onClose={() => setActiveDialog(undefined)}
              mapsId={[]}
              fromEditor
            />
            <Dialog
              open={mindMapCopilotDialogOpen}
              onClose={handleMindMapCopilotDialogClose}
              aria-labelledby="mindmap-copilot-dialog-title"
              aria-describedby="mindmap-copilot-dialog-description"
            >
              <DialogTitle id="mindmap-copilot-dialog-title">
                <FormattedMessage
                  id="maps.copilot-dialog.title"
                  defaultMessage="ChatGPT-powered Mindmap Copilot"
                />
              </DialogTitle>
              <DialogContent>
                <DialogContentText id="mindmap-copilot-dialog-description">
                  <FormattedMessage
                    id="maps.copilot-dialog.description"
                    defaultMessage="ChatGPT-powered AI Copilot is a brainstorming assistant that turns your prompts into structured mind maps. We'll open it in a new tab so you can expand ideas, generate topics, and bring the best ones back to WiseMapping."
                  />
                </DialogContentText>
              </DialogContent>
              <DialogActions sx={{ justifyContent: 'center', pb: 3 }}>
                <Button
                  onClick={handleMindMapCopilotDialogContinue}
                  variant="contained"
                  color="primary"
                >
                  <FormattedMessage
                    id="maps.copilot-dialog.continue"
                    defaultMessage="Open Copilot"
                  />
                </Button>
              </DialogActions>
            </Dialog>

            <RightButtonGroup>
              <ThemeToggleButton />
              <LanguageMenu />
              <AccountMenu />
            </RightButtonGroup>
          </Toolbar>
        </PageAppBar>
        <MobileDrawer
          expanded={desktopDrawerOpen}
          container={container}
          variant={'temporary'}
          open={mobileDrawerOpen}
          onClose={handleMobileDrawerToggle}
          ModalProps={{
            keepMounted: true,
          }}
        >
          {drawerItemsList}
        </MobileDrawer>
        <DesktopDrawer variant="permanent" expanded={desktopDrawerOpen} data-testid="maps-filters">
          {drawerItemsList}
        </DesktopDrawer>
        <PageContent role="main">
          <ToolbarSpacer />
          <section
            aria-label={intl.formatMessage({ id: 'common.maps-list', defaultMessage: 'Maps list' })}
            data-testid="maps-list-section"
          >
            <MapsList filter={filter} title={listTitle} />
          </section>
        </PageContent>

        {/* Floating Help Button */}
        <HelpButtonBox>
          <HelpMenu onStartTour={handleTourRequest} />
        </HelpButtonBox>
      </PageRoot>
      {showTour && <MapsTour onEnd={handleTourEnd} />}
      {label && labelToDelete !== undefined && (
        <LabelDeleteConfirm
          onClose={() => setLabelToDelete(undefined)}
          onConfirm={() => {
            handleLabelDelete(labelToDelete);
            setLabelToDelete(undefined);
          }}
          label={label}
        />
      )}
    </IntlProvider>
  );
};

export default MapsPage;
