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

const PT: LocaleMessages = {
  LOADING: 'Carregando...',
  TOPIC_IN_USE: '{name} está trabalhando neste tópico. Tente de novo quando terminar.',
  UNDO_NOT_POSSIBLE: 'Essa alteração não pode ser desfeita: outra pessoa mudou o mesmo depois.',
  ZOOM_IN_ERROR: 'Zoom muito alto.',
  ZOOM_ERROR: 'Não é possível aplicar mais zoom.',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED: 'Não foi possível criar o tópico. Selecione apenas um tópico.',
  ONE_TOPIC_MUST_BE_SELECTED: 'Não foi possível criar o tópico. Selecione um tópico.',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED_COLLAPSE:
    'Não é possível recolher os filhos. Selecione um tópico.',
  SAVE_COULD_NOT_BE_COMPLETED: 'Não foi possível salvar. Tente novamente mais tarde.',
  MAIN_TOPIC: 'Tópico principal',
  SUB_TOPIC: 'Subtópico',
  ISOLATED_TOPIC: 'Tópico isolado',
  CENTRAL_TOPIC: 'Tópico central',
  ENTITIES_COULD_NOT_BE_DELETED:
    'Não foi possível excluir o tópico ou relacionamento. Selecione pelo menos um elemento do mapa.',
  CLIPBOARD_IS_EMPTY: 'Nada para copiar. A área de transferência está vazia.',
  CENTRAL_TOPIC_CAN_NOT_BE_DELETED: 'O tópico central não pode ser excluído.',
  CENTRAL_TOPIC_CAN_NOT_HAVE_BOUNDARY: 'O tópico central não pode ter um contorno.',
  RELATIONSHIP_COULD_NOT_BE_CREATED:
    'Não foi possível criar o relacionamento. Selecione primeiro o tópico de origem do relacionamento.',
  SESSION_EXPIRED: 'Sua sessão expirou. Faça login novamente.',
  CENTRAL_TOPIC_CONNECTION_STYLE_CAN_NOT_BE_CHANGED:
    'O estilo de conexão do tópico central não pode ser alterado.',
  CENTRAL_TOPIC_STYLE_CAN_NOT_BE_CHANGED:
    'O tópico central não pode ser alterado para o estilo de linha.',
  TAB_TO_CREATE_CHILD: 'para criar filho',
  ENTER_TO_CREATE_SIBLING: 'para criar irmão',
  PLUS_TOOLTIP_CREATE_CHILD: 'Criar tópico filho',
  PLUS_TOOLTIP_CREATE_SIBLING: 'Criar tópico irmão',
  TOPIC_WIDTH_TOOLTIP: 'Arraste para mudar a largura. Clique duas vezes para largura automática.',
  LINK: 'Link',
  MAP_LINK: 'Mapa mental',
  NOTE: 'Nota',
  DELETE_STICKY_NOTE: 'Excluir nota adesiva',
  TASK_PRIORITY: 'Prioridade',
  TASK_DUE: 'Prazo',
  TASK_OVERDUE: 'Atrasada',
  TASK_PROGRESS_IS_DERIVED: 'O progresso deste tópico é calculado a partir dos seus subtópicos.',
};

export default PT;
