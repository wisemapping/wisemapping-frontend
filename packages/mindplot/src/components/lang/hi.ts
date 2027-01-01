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

const HI: LocaleMessages = {
  LOADING: 'लोड हो रहा है ..',
  TOPIC_IN_USE: '{name} इस विषय पर काम कर रहे हैं। उनके पूरा करने के बाद फिर कोशिश करें।',
  UNDO_NOT_POSSIBLE: 'यह बदलाव वापस नहीं लिया जा सकता: बाद में किसी और ने इसे बदल दिया।',
  ZOOM_IN_ERROR: 'ज़ूम बहुत अधिक है।',
  ZOOM_ERROR: 'अधिक ज़ूम नहीं किया जा सकता।',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED: 'विषय नहीं बनाया जा सका। केवल एक विषय का चयन किया जाना चाहिए।',
  ONE_TOPIC_MUST_BE_SELECTED: 'विषय नहीं बनाया जा सका। एक विषय का चयन किया जाना चाहिए।',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED_COLLAPSE:
    'बच्चों को समेटा नहीं जा सकता। एक विषय का चयन किया जाना चाहिए।',
  SAVE_COULD_NOT_BE_COMPLETED: 'सहेजना पूरा नहीं हो सका, कृपया बाद में फिर से कोशिश करें।',
  MAIN_TOPIC: 'मुख्य विषय',
  SUB_TOPIC: 'उप विषय',
  ISOLATED_TOPIC: 'अलग विषय',
  CENTRAL_TOPIC: 'केंद्रीय विषय',
  ENTITIES_COULD_NOT_BE_DELETED:
    'विषय या संबंध नहीं हटाया जा सका। कम से कम एक मानचित्र इकाई का चयन किया जाना चाहिए।',
  CLIPBOARD_IS_EMPTY: 'कॉपी करने के लिए कुछ नहीं। क्लिपबोर्ड खाली है।',
  CENTRAL_TOPIC_CAN_NOT_BE_DELETED: 'केंद्रीय विषय को हटाया नहीं जा सकता।',
  CENTRAL_TOPIC_CAN_NOT_HAVE_BOUNDARY: 'केंद्रीय विषय की सीमा नहीं हो सकती।',
  RELATIONSHIP_COULD_NOT_BE_CREATED:
    'संबंध नहीं बनाया जा सका। पहले एक मूल संबंध विषय का चयन किया जाना चाहिए।',
  SESSION_EXPIRED: 'आपका सत्र समाप्त हो गया है, कृपया फिर से लॉग इन करें।',
  CENTRAL_TOPIC_CONNECTION_STYLE_CAN_NOT_BE_CHANGED: 'केंद्रीय विषय के लिए कनेक्शन शैली नहीं बदली जा सकती।',
  CENTRAL_TOPIC_STYLE_CAN_NOT_BE_CHANGED: 'केंद्रीय विषय को लाइन शैली में नहीं बदला जा सकता।',
  TAB_TO_CREATE_CHILD: 'बच्चा बनाने के लिए',
  ENTER_TO_CREATE_SIBLING: 'सहोदर बनाने के लिए',
  PLUS_TOOLTIP_CREATE_CHILD: 'बच्चा विषय बनाएं',
  PLUS_TOOLTIP_CREATE_SIBLING: 'सहोदर विषय बनाएं',
  TOPIC_WIDTH_TOOLTIP: 'चौड़ाई बदलने के लिए खींचें। स्वचालित चौड़ाई के लिए डबल क्लिक करें।',
  LINK: 'लिंक',
  MAP_LINK: 'माइंड मैप',
  NOTE: 'नोट',
  DELETE_STICKY_NOTE: 'स्टिकी नोट हटाएं',
  TASK_PRIORITY: 'प्राथमिकता',
  TASK_DUE: 'नियत तिथि',
  TASK_OVERDUE: 'समय सीमा पार',
  TASK_PROGRESS_IS_DERIVED: 'इस विषय की प्रगति इसके उपविषयों से निकाली जाती है।',
};

export default HI;
