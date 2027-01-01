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

const VI: LocaleMessages = {
  LOADING: 'Đang tải ..',
  TOPIC_IN_USE: '{name} đang làm việc trên chủ đề này. Hãy thử lại khi họ làm xong.',
  UNDO_NOT_POSSIBLE:
    'Không thể hoàn tác thay đổi đó: sau đó đã có người khác thay đổi cùng nội dung.',
  ZOOM_IN_ERROR: 'Mức phóng to quá cao.',
  ZOOM_ERROR: 'Không thể thu phóng thêm nữa.',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED: 'Không thể tạo chủ đề. Chỉ được chọn một chủ đề.',
  ONE_TOPIC_MUST_BE_SELECTED: 'Không thể tạo chủ đề. Cần chọn một chủ đề.',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED_COLLAPSE:
    'Không thể thu gọn các chủ đề con. Cần chọn một chủ đề.',
  SAVE_COULD_NOT_BE_COMPLETED: 'Không thể lưu, vui lòng thử lại sau.',
  MAIN_TOPIC: 'Chủ đề chính',
  SUB_TOPIC: 'Chủ đề con',
  ISOLATED_TOPIC: 'Chủ đề độc lập',
  CENTRAL_TOPIC: 'Chủ đề trung tâm',
  ENTITIES_COULD_NOT_BE_DELETED:
    'Không thể xóa chủ đề hoặc mối quan hệ. Cần chọn ít nhất một thành phần của sơ đồ.',
  CLIPBOARD_IS_EMPTY: 'Không có gì để sao chép. Bộ nhớ tạm đang trống.',
  CENTRAL_TOPIC_CAN_NOT_BE_DELETED: 'Không thể xóa chủ đề trung tâm.',
  CENTRAL_TOPIC_CAN_NOT_HAVE_BOUNDARY: 'Chủ đề trung tâm không thể có đường bao.',
  RELATIONSHIP_COULD_NOT_BE_CREATED:
    'Không thể tạo mối quan hệ. Trước tiên cần chọn chủ đề bắt đầu của mối quan hệ.',
  SESSION_EXPIRED: 'Phiên làm việc của bạn đã hết hạn, vui lòng đăng nhập lại.',
  CENTRAL_TOPIC_CONNECTION_STYLE_CAN_NOT_BE_CHANGED:
    'Không thể thay đổi kiểu đường nối của chủ đề trung tâm.',
  CENTRAL_TOPIC_STYLE_CAN_NOT_BE_CHANGED: 'Không thể đổi chủ đề trung tâm sang kiểu đường kẻ.',
  TAB_TO_CREATE_CHILD: 'để tạo chủ đề con',
  ENTER_TO_CREATE_SIBLING: 'để tạo chủ đề cùng cấp',
  PLUS_TOOLTIP_CREATE_CHILD: 'Tạo chủ đề con',
  PLUS_TOOLTIP_CREATE_SIBLING: 'Tạo chủ đề cùng cấp',
  TOPIC_WIDTH_TOOLTIP: 'Kéo để thay đổi chiều rộng. Nhấp đúp để dùng chiều rộng tự động.',
  LINK: 'Liên kết',
  MAP_LINK: 'Sơ đồ tư duy',
  NOTE: 'Ghi chú',
  DELETE_STICKY_NOTE: 'Xóa giấy ghi chú',
  TASK_PRIORITY: 'Mức ưu tiên',
  TASK_DUE: 'Đến hạn',
  TASK_OVERDUE: 'Quá hạn',
  TASK_PROGRESS_IS_DERIVED: 'Tiến độ của chủ đề này được tính từ các chủ đề con.',
};

export default VI;
