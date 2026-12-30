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
import { formatTooltip } from '../visualization-toolbar/utils';
import React, {
  ReactElement,
  useCallback,
  useEffect,
  useState,
  useRef,
  useSyncExternalStore,
} from 'react';
import MaterialToolbar from '@mui/material/Toolbar';
import useMediaQuery from '@mui/material/useMediaQuery';
import MaterialAppBar from '@mui/material/AppBar';
import { ToolbarMenuItem } from '../toolbar';
import type ActionConfig from '../../classes/action/action-config';
import type { ButtonAction, CustomAction, MenuAction } from '../../classes/action/action-config';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import MoreMenu from '../touch/more-menu';
import { TouchMaterialToolbar, TouchTitle, TouchTools } from './styled';
import Editor from '../../classes/model/editor';
import Capability from '../../classes/action/capability';
import Tooltip from '@mui/material/Tooltip';
import UndoOutlinedIcon from '@mui/icons-material/UndoOutlined';
import RedoOutlinedIcon from '@mui/icons-material/RedoOutlined';
import RestoreOutlinedIcon from '@mui/icons-material/RestoreOutlined';
import PrintOutlinedIcon from '@mui/icons-material/PrintOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import StarRateRoundedIcon from '@mui/icons-material/StarRateRounded';
import HelpOutlineOutlinedIcon from '@mui/icons-material/InfoOutlined';
import ArrowBackIosNewOutlinedIcon from '@mui/icons-material/ArrowBackIosNewOutlined';
import PaletteOutlinedIcon from '@mui/icons-material/PaletteOutlined';
import Brightness4 from '@mui/icons-material/Brightness4';
import Brightness7 from '@mui/icons-material/Brightness7';
import HelpOutlineIcon from '@mui/icons-material/HelpOutlineOutlined';
import Paper from '@mui/material/Paper';
import AccountTreeIcon from '@mui/icons-material/AccountTree';
import Typography from '@mui/material/Typography';
import SaveStatus from './save-status';
import UndoAndRedo from '../action-widget/button/undo-and-redo';
import Button from '@mui/material/Button';
import LogoTextBlackSvg from '../../../images/logo-text-black.svg';
import LogoTextOrangeSvg from '../../../images/logo-text-orange.svg';
import IconButton from '@mui/material/IconButton';
import { ToolbarActionType } from '../toolbar/ToolbarActionType';
import MapInfo from '../../classes/model/map-info';
import { useIntl } from 'react-intl';
import ThemeEditor from '../action-widget/pane/theme-editor';
import LayoutSelector from '../action-widget/pane/layout-selector';
import buildNodeProperties from '../../classes/model/node-properties';
import TextField from '@mui/material/TextField';
import { $notify } from '@wisemapping/mindplot';
import { useTheme } from '../../contexts/ThemeContext';
import { trackAppBarAction } from '../../utils/analytics';

interface AppBarProps {
  model: Editor | undefined;
  mapInfo: MapInfo;
  capability: Capability;
  onAction: (type: ToolbarActionType) => void;
  /** Receives the place for the tools of the map, on a touch screen. */
  touchToolsRef?: ((place: HTMLElement | null) => void) | undefined;
  accountConfig?: React.ReactElement | undefined;
  /** What the help shows: without it, there is no help. */
  renderHelp?: ((close: () => void) => React.ReactElement) | undefined;
  /** The other people on the map, when it is shared with them. */
  participants?: React.ReactElement | undefined;
}

const appBarDivisor = {
  render: () => <Typography component="div" sx={{ flexGrow: 1 }} />,
};

const StarredOnStyle = {
  color: '#FDDA0D',
};

const StarredOffStyle = {
  color: 'gray',
};

const AppBar = ({
  model,
  mapInfo,
  capability,
  onAction,
  touchToolsRef,
  accountConfig,
  renderHelp,
  participants,
}: AppBarProps): ReactElement => {
  const [isStarred, setIsStarred] = useState<undefined | boolean>(undefined);
  const [isEditingTitle, setIsEditingTitle] = useState<boolean>(false);
  const [editedTitle, setEditedTitle] = useState<string>(() => mapInfo.getTitle());
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [currentTitle, setCurrentTitle] = useState<string>(() => mapInfo.getTitle());
  const canRename = !capability.isHidden('rename');

  // Another map: its title replaces the previous one. Adjusted while rendering, not in an effect,
  // so the bar never shows a frame of the previous map's title.
  const [seenMapInfo, setSeenMapInfo] = useState(mapInfo);
  if (mapInfo !== seenMapInfo) {
    setSeenMapInfo(mapInfo);
    const latestTitle = mapInfo.getTitle();
    setCurrentTitle(latestTitle);
    setEditedTitle(latestTitle);
  }

  // Renaming taken away mid-edit: the edit is discarded. Adjusted while rendering, like the above.
  if (!canRename && isEditingTitle) {
    setIsEditingTitle(false);
    setEditedTitle(currentTitle);
  }

  // Whether the map has loaded is designer state: read it from the designer, and listen for the
  // load (the designer may not be built yet, which reads as "not loaded").
  const subscribeToMapLoad = useCallback(
    (onChange: () => void): (() => void) => {
      const designer = (() => {
        try {
          return model?.getDesigner();
        } catch {
          return undefined;
        }
      })();
      if (!designer) {
        return () => undefined;
      }
      designer.addEvent('loadSuccess', onChange);
      return () => {
        designer.removeEvent('loadSuccess', onChange);
      };
    },
    [model],
  );
  const isMapLoaded = useSyncExternalStore(
    subscribeToMapLoad,
    () => model?.isMapLoadded() ?? false,
  );
  const inputRef = useRef<HTMLInputElement>(null);
  const intl = useIntl();
  const { mode, toggleMode } = useTheme();
  const isWide = useMediaQuery('(min-width: 600px)');

  const handleStarredOnClick = () => {
    const newStatus = !isStarred;
    trackAppBarAction('starred', newStatus ? 'star' : 'unstar');
    mapInfo.updateStarred(newStatus).then(() => setIsStarred(newStatus));
  };

  const handleTitleClick = () => {
    if (!canRename) {
      return;
    }
    trackAppBarAction('rename_map');
    setIsEditingTitle(true);
    setEditedTitle(currentTitle);
  };

  const handleTitleSave = async () => {
    if (editedTitle.trim() === '' || editedTitle === currentTitle) {
      setIsEditingTitle(false);
      return;
    }

    setIsSaving(true);
    try {
      await mapInfo.updateTitle(editedTitle.trim());
      setCurrentTitle(editedTitle.trim());
      setIsEditingTitle(false);
      // Update the document title as well
      document.title = `${editedTitle.trim()} | WiseMapping`;
      // Show success notification
      $notify(
        intl.formatMessage({
          id: 'appbar.title-renamed',
          defaultMessage: 'Mindmap renamed',
        }),
      );
    } catch (error) {
      console.error(
        intl.formatMessage({
          id: 'appbar.error-saving-title',
          defaultMessage: 'Error saving',
        }),
        error,
      );
      $notify(
        intl.formatMessage({
          id: 'appbar.title-not-renamed',
          defaultMessage: 'The mind map could not be renamed. Try again later.',
        }),
      );
      // Revert to original title on error
      setEditedTitle(currentTitle);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTitleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Enter') {
      handleTitleSave();
    } else if (event.key === 'Escape') {
      handleTitleCancel();
    }
  };

  const handleTitleCancel = () => {
    setIsEditingTitle(false);
    setEditedTitle(currentTitle);
  };

  // Focus input when editing starts
  useEffect(() => {
    if (isEditingTitle && inputRef.current) {
      const inputElement = inputRef.current.querySelector('input');
      if (inputElement) {
        inputElement.focus();
        // Position cursor at the end of the text instead of selecting all
        const length = inputElement.value.length;
        inputElement.setSelectionRange(length, length);
      }
    }
  }, [isEditingTitle]);

  const readOnlyTitleField = (
    <TextField
      value={currentTitle}
      variant="outlined"
      size="small"
      onClick={canRename ? handleTitleClick : undefined}
      data-testid="app-bar-title"
      sx={{
        cursor: canRename ? 'pointer' : 'default',
        '& .MuiOutlinedInput-root': {
          fontSize: '1rem',
          height: '32px',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: 'transparent',
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: canRename ? (theme) => theme.palette.primary.main : 'transparent',
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: 'transparent',
          },
        },
        '& .MuiOutlinedInput-input': {
          padding: '6px 8px',
          cursor: canRename ? 'pointer' : 'default',
        },
      }}
      slotProps={{
        input: { readOnly: true },
      }}
    />
  );

  const readOnlyTitleDisplay = canRename ? (
    <Tooltip
      title={intl.formatMessage({
        id: 'appbar.tooltip-rename',
        defaultMessage: 'Rename',
      })}
    >
      {readOnlyTitleField}
    </Tooltip>
  ) : (
    readOnlyTitleField
  );

  useEffect(() => {
    if (capability.isHidden('starred')) {
      return undefined;
    }
    // A late answer for a previous map must not overwrite the current one ...
    let active = true;
    mapInfo
      .isStarred()
      .then((value) => {
        if (active) {
          setIsStarred(value);
        }
      })
      .catch((e) => {
        console.error(`Unexpected error loading starred status-> ${e}`);
      });
    return () => {
      active = false;
    };
  }, [capability, mapInfo]);

  const back: ButtonAction = {
    icon: <ArrowBackIosNewOutlinedIcon />,
    tooltip: intl.formatMessage({
      id: 'appbar.back-to-map-list',
      defaultMessage: 'Back to maps list',
    }),
    'data-testid': 'app-bar-back-button',
    onClick: () => {
      trackAppBarAction('back_to_maps_list');
      onAction('back');
    },
  };

  const saveStatus: CustomAction = {
    render: () => (model ? <SaveStatus model={model} /> : <></>),
    visible: capability.savesMap(),
  };

  const undo: CustomAction = {
    render: () => (
      <UndoAndRedo
        configuration={{
          icon: <UndoOutlinedIcon />,
          tooltip: formatTooltip(
            intl.formatMessage({ id: 'appbar.tooltip-undo', defaultMessage: 'Undo' }),
            'Z',
          ),
          onClick: () => {
            trackAppBarAction('undo');
            model!.getDesigner().undo();
          },
        }}
        isEnabled={(event) => event.undoSteps > 0}
        model={model}
      />
    ),
    visible: !capability.isHidden('undo-changes'),
  };

  const redo: CustomAction = {
    render: () => (
      <UndoAndRedo
        configuration={{
          icon: <RedoOutlinedIcon />,
          tooltip: formatTooltip(
            intl.formatMessage({ id: 'appbar.tooltip-redo', defaultMessage: 'Redo' }),
            'Shift + Z',
          ),
          onClick: () => {
            trackAppBarAction('redo');
            model!.getDesigner().redo();
          },
        }}
        isEnabled={(event) => event.redoSteps > 0}
        model={model}
      />
    ),
    visible: !capability.isHidden('redo-changes'),
  };

  const info: ButtonAction = {
    icon: <HelpOutlineOutlinedIcon />,
    onClick: () => {
      trackAppBarAction('info');
      onAction('info');
    },
    tooltip: intl.formatMessage({ id: 'appbar.tooltip-info', defaultMessage: 'Information' }),
    visible: !capability.isHidden('info'),
  };

  const history: ButtonAction = {
    icon: <RestoreOutlinedIcon />,
    onClick: () => {
      trackAppBarAction('history');
      onAction('history');
    },
    tooltip: intl.formatMessage({
      id: 'appbar.tooltip-history',
      defaultMessage: 'Changes History',
    }),
    visible: !capability.isHidden('history'),
  };

  const theme: MenuAction = {
    icon: <PaletteOutlinedIcon />,
    tooltip: intl.formatMessage({ id: 'appbar.tooltip-theme', defaultMessage: 'Theme' }),
    options: [
      {
        render: (closeModal) => {
          if (model) {
            return (
              <ThemeEditor
                closeModal={closeModal}
                themeModel={buildNodeProperties(model.getDesigner()).theme}
              />
            );
          }
          return <div>Theme Editor not available</div>;
        },
      },
    ],
    visible: !capability.isHidden('theme'),
    disabled: () => !isMapLoaded,
  };

  const layout: MenuAction = {
    icon: <AccountTreeIcon />,
    'data-testid': 'app-bar-layout-button',
    tooltip: intl.formatMessage({
      id: 'appbar.tooltip-change-layout',
      defaultMessage: 'Change Layout',
    }),
    options: [
      {
        render: (closeModal) => {
          if (model) {
            return (
              <LayoutSelector
                closeModal={closeModal}
                layoutModel={buildNodeProperties(model.getDesigner()).layout}
              />
            );
          }
          return <div>Layout Selector not available</div>;
        },
      },
    ],
    visible: !capability.isHidden('layout'),
    disabled: () => !isMapLoaded,
  };

  const print: ButtonAction = {
    icon: <PrintOutlinedIcon />,
    onClick: () => {
      trackAppBarAction('print');
      onAction('print');
    },
    tooltip: intl.formatMessage({ id: 'appbar.tooltip-print', defaultMessage: 'Print' }),
    visible: !capability.isHidden('print'),
  };

  const exportMap: ButtonAction = {
    icon: <FileDownloadOutlinedIcon />,
    'data-testid': 'app-bar-export-button',
    onClick: () => {
      trackAppBarAction('export');
      onAction('export');
    },
    tooltip: intl.formatMessage({ id: 'appbar.tooltip-export', defaultMessage: 'Export' }),
    visible: !capability.isHidden('export'),
    disabled: () => !isMapLoaded,
  };

  const darkMode: ButtonAction = {
    icon: mode === 'dark' ? <Brightness7 /> : <Brightness4 />,
    tooltip: intl.formatMessage({
      id: 'appbar.tooltip-theme-toggle',
      defaultMessage: 'Toggle Theme',
    }),
    onClick: () => {
      trackAppBarAction('theme_toggle');
      toggleMode();
    },
  };

  const help: MenuAction = {
    icon: <HelpOutlineIcon />,
    'data-testid': 'app-bar-help-button',
    tooltip: intl.formatMessage({ id: 'appbar.tooltip-help', defaultMessage: 'Help' }),
    onClick: () => trackAppBarAction('help'),
    options: [
      {
        render: (closeModal) => (
          <Paper elevation={capability.isMobile ? 0 : 4}>{renderHelp?.(closeModal)}</Paper>
        ),
      },
    ],
    visible: renderHelp !== undefined,
  };

  const people: CustomAction = {
    render: () => participants,
    visible: participants !== undefined,
  };

  const account: CustomAction = {
    // Renders nothing when no account configuration is provided.
    render: () => accountConfig,
    visible: !capability.isHidden('account'),
  };

  const signUp: CustomAction = {
    render: () => (
      <Tooltip
        title={intl.formatMessage({ id: 'appbar.tooltip-signup', defaultMessage: 'Sign Up' })}
      >
        <Button
          variant="contained"
          onClick={() => {
            trackAppBarAction('sign_up');
            window.location.href = '/c/registration';
          }}
        >
          {intl.formatMessage({ id: 'appbar.button-signup', defaultMessage: 'Sign Up' })}
        </Button>
      </Tooltip>
    ),
    visible: !capability.isHidden('sign-up'),
  };

  const share: CustomAction = {
    render: () => (
      <Tooltip
        title={intl.formatMessage({
          id: 'appbar.tooltip-shared',
          defaultMessage: 'Share for Collaboration',
        })}
      >
        <Button
          variant="contained"
          data-testid="app-bar-share-button"
          onClick={() => {
            trackAppBarAction('share');
            onAction('share');
          }}
        >
          {intl.formatMessage({ id: 'appbar.shared-button', defaultMessage: 'Share' })}
        </Button>
      </Tooltip>
    ),
    visible: !capability.isHidden('share'),
  };

  const titleField =
    isEditingTitle && canRename ? (
      <TextField
        ref={inputRef}
        value={editedTitle}
        onChange={(e) => setEditedTitle(e.target.value)}
        onKeyDown={handleTitleKeyDown}
        onBlur={handleTitleSave}
        variant="outlined"
        size="small"
        data-testid="app-bar-title"
        sx={{
          '& .MuiOutlinedInput-root': {
            fontSize: '1rem',
            height: '32px',
            outline: (theme) => `2px solid ${theme.palette.primary.main}`,
            borderRadius: '4px',
            '& fieldset': {
              border: 'none',
            },
          },
          '& .MuiOutlinedInput-input': {
            padding: '6px 8px',
          },
        }}
        disabled={isSaving}
      />
    ) : (
      readOnlyTitleDisplay
    );

  const desktopConfig: (ActionConfig | undefined)[] = [
    back,
    {
      render: () => (
        <img
          src={mode === 'light' ? LogoTextBlackSvg : LogoTextOrangeSvg}
          aria-label={intl.formatMessage({
            id: 'appbar.logo-aria-label',
            defaultMessage: 'WiseMapping Logo',
          })}
        />
      ),
      visible: !capability.isHidden('appbar-title'),
    },
    {
      render: () => (
        <div
          style={{
            marginLeft: '1.5rem',
            marginRight: '1.5rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          {titleField}
        </div>
      ),
      visible: !capability.isHidden('appbar-title'),
    },
    saveStatus,
    undefined,
    undo,
    redo,
    undefined,
    info,
    history,
    {
      render: () => (
        <Tooltip
          title={intl.formatMessage({ id: 'appbar.tooltip-starred', defaultMessage: 'Starred' })}
        >
          <IconButton size="small" onClick={handleStarredOnClick}>
            <StarRateRoundedIcon
              color="action"
              style={isStarred ? StarredOnStyle : StarredOffStyle}
            />
          </IconButton>
        </Tooltip>
      ),
      visible: !capability.isHidden('starred'),
    },
    appBarDivisor,
    theme,
    layout,
    print,
    exportMap,
    darkMode,
    help,
    people,
    share,
    account,
    signUp,
  ];

  if (capability.isMobile) {
    // The tools that do not fit go to a menu, by their names.
    const more: (ButtonAction | MenuAction)[] = [
      {
        icon: <ShareOutlinedIcon />,
        tooltip: intl.formatMessage({ id: 'appbar.shared-button', defaultMessage: 'Share' }),
        'data-testid': 'app-bar-share-menu-item',
        onClick: () => {
          trackAppBarAction('share');
          onAction('share');
        },
        visible: !capability.isHidden('share'),
      },
      {
        icon: <StarRateRoundedIcon style={isStarred ? StarredOnStyle : StarredOffStyle} />,
        tooltip: intl.formatMessage({ id: 'appbar.tooltip-starred', defaultMessage: 'Starred' }),
        onClick: handleStarredOnClick,
        visible: !capability.isHidden('starred'),
      },
      theme,
      layout,
      exportMap,
      print,
      history,
      info,
      darkMode,
      help,
    ];
    return (
      <MaterialAppBar
        role="menubar"
        position="absolute"
        data-canvas-inset="top"
        color="default"
        className="no-print"
      >
        <TouchMaterialToolbar disableGutters>
          <ToolbarMenuItem configuration={back} />
          <TouchTitle>{!capability.isHidden('appbar-title') && titleField}</TouchTitle>
          <ToolbarMenuItem configuration={saveStatus} />
          <TouchTools ref={touchToolsRef} />
          <ToolbarMenuItem configuration={undo} />
          <ToolbarMenuItem configuration={redo} />
          <ToolbarMenuItem configuration={people} />
          {isWide && <ToolbarMenuItem configuration={share} />}
          <ToolbarMenuItem configuration={account} />
          <ToolbarMenuItem configuration={signUp} />
          <MoreMenu actions={more} />
        </TouchMaterialToolbar>
      </MaterialAppBar>
    );
  }

  return (
    <>
      <MaterialAppBar
        role="menubar"
        position="absolute"
        data-canvas-inset="top"
        color="default"
        className="material-menubar"
        sx={{
          '& .MuiButtonBase-root': {
            marginX: '1rem',
          },
        }}
      >
        <MaterialToolbar>
          {desktopConfig.map((c, i) => {
            // eslint-disable-next-line @eslint-react/no-array-index-key -- a toolbar built once, never reordered
            return <ToolbarMenuItem key={i} configuration={c} vertical={c === help} />;
          })}
        </MaterialToolbar>
      </MaterialAppBar>
    </>
  );
};

export default AppBar;
