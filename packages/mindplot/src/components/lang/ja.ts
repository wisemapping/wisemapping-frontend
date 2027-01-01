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

import type { LocaleMessages } from './en';

const JA: LocaleMessages = {
  LOADING: '読み込み中...',
  TOPIC_IN_USE: '{name} さんがこのトピックを編集中です。終わってからもう一度お試しください。',
  UNDO_NOT_POSSIBLE: 'この変更は元に戻せません。その後、他の人が同じ箇所を変更しました。',
  ZOOM_IN_ERROR: 'ズーム倍率が高すぎます。',
  ZOOM_ERROR: 'これ以上ズームできません。',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED: 'トピックを作成できません。トピックを1つだけ選択してください。',
  ONE_TOPIC_MUST_BE_SELECTED: 'トピックを作成できません。トピックを1つ選択してください。',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED_COLLAPSE:
    '子トピックを折りたためません。トピックを1つ選択してください。',
  SAVE_COULD_NOT_BE_COMPLETED: '保存できませんでした。しばらくしてからもう一度お試しください。',
  MAIN_TOPIC: 'メイントピック',
  SUB_TOPIC: 'サブトピック',
  ISOLATED_TOPIC: '独立トピック',
  CENTRAL_TOPIC: '中心トピック',
  ENTITIES_COULD_NOT_BE_DELETED:
    'トピックまたは関係を削除できません。マップの要素を少なくとも1つ選択してください。',
  CLIPBOARD_IS_EMPTY: 'コピーするものがありません。クリップボードは空です。',
  CENTRAL_TOPIC_CAN_NOT_BE_DELETED: '中心トピックは削除できません。',
  CENTRAL_TOPIC_CAN_NOT_HAVE_BOUNDARY: '中心トピックに境界線は付けられません。',
  RELATIONSHIP_COULD_NOT_BE_CREATED:
    '関係を作成できません。先に関係の起点となるトピックを選択してください。',
  SESSION_EXPIRED: 'セッションの有効期限が切れました。もう一度ログインしてください。',
  CENTRAL_TOPIC_CONNECTION_STYLE_CAN_NOT_BE_CHANGED: '中心トピックの接続スタイルは変更できません。',
  CENTRAL_TOPIC_STYLE_CAN_NOT_BE_CHANGED: '中心トピックを線形スタイルに変更することはできません。',
  TAB_TO_CREATE_CHILD: '子トピックを作成',
  ENTER_TO_CREATE_SIBLING: '兄弟トピックを作成',
  PLUS_TOOLTIP_CREATE_CHILD: '子トピックを作成',
  PLUS_TOOLTIP_CREATE_SIBLING: '兄弟トピックを作成',
  TOPIC_WIDTH_TOOLTIP: 'ドラッグして幅を変更します。ダブルクリックで自動幅に戻ります。',
  LINK: 'リンク',
  MAP_LINK: 'マインドマップ',
  NOTE: 'ノート',
  DELETE_STICKY_NOTE: '付箋を削除',
  TASK_PRIORITY: '優先度',
  TASK_DUE: '期限',
  TASK_OVERDUE: '期限切れ',
  TASK_PROGRESS_IS_DERIVED: 'このトピックの進捗はサブトピックから計算されます。',
};

export default JA;
