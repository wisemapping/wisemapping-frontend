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

const ZH: LocaleMessages = {
  LOADING: '加载......',
  TOPIC_IN_USE: '{name} 正在编辑此主题。请等对方完成后再试。',
  UNDO_NOT_POSSIBLE: '无法撤销该更改：其他人之后修改了相同的内容。',
  ZOOM_IN_ERROR: '放大比例过高。',
  ZOOM_ERROR: '无法再缩放了。',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED: '无法创建主题。只能选择一个主题。',
  ONE_TOPIC_MUST_BE_SELECTED: '无法创建主题。必须选择一个主题。',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED_COLLAPSE: '无法折叠子节点，必须只选择一个主题。',
  SAVE_COULD_NOT_BE_COMPLETED: '无法完成保存，请稍后再试。',
  MAIN_TOPIC: '重点主题',
  SUB_TOPIC: '子主题',
  ISOLATED_TOPIC: '独立主题',
  CENTRAL_TOPIC: '中心主题',
  ENTITIES_COULD_NOT_BE_DELETED: '无法删除主题或关系。至少选择一个脑图实体。',
  CLIPBOARD_IS_EMPTY: '没有东西可以复制。剪贴板是空的。',
  CENTRAL_TOPIC_CAN_NOT_BE_DELETED: '无法删除中心主题。',
  CENTRAL_TOPIC_CAN_NOT_HAVE_BOUNDARY: '中心主题不能有边界。',
  RELATIONSHIP_COULD_NOT_BE_CREATED: '无法创建关系。必须先选择要建立关系的主题。',
  SESSION_EXPIRED: '您的会话已过期，请重新登录。',
  CENTRAL_TOPIC_CONNECTION_STYLE_CAN_NOT_BE_CHANGED: '无法更改中心主题的连接样式。',
  CENTRAL_TOPIC_STYLE_CAN_NOT_BE_CHANGED: '无法将中心主题更改为线条样式。',
  TAB_TO_CREATE_CHILD: '创建子主题',
  ENTER_TO_CREATE_SIBLING: '创建同级主题',
  PLUS_TOOLTIP_CREATE_CHILD: '创建子主题',
  PLUS_TOOLTIP_CREATE_SIBLING: '创建同级主题',
  TOPIC_WIDTH_TOOLTIP: '拖动以更改宽度。双击恢复自动宽度。',
  LINK: '链接',
  MAP_LINK: '思维导图',
  NOTE: '笔记',
  DELETE_STICKY_NOTE: '删除便利贴',
  TASK_PRIORITY: '优先级',
  TASK_DUE: '截止日期',
  TASK_OVERDUE: '已逾期',
  TASK_PROGRESS_IS_DERIVED: '此主题的进度由其子主题计算得出。',
};

export default ZH;
