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

const FR: LocaleMessages = {
  LOADING: 'Chargement ...',
  TOPIC_IN_USE: '{name} travaille sur ce sujet. Réessayez quand cette personne aura terminé.',
  UNDO_NOT_POSSIBLE:
    'Cette modification ne peut pas être annulée : quelqu’un d’autre a changé la même chose depuis.',
  ZOOM_IN_ERROR: 'Zoom trop grand.',
  ZOOM_ERROR: 'Impossible de zoomer plus.',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED:
    'Impossible de créer un noeud. Un seul noeud doit être sélectionné.',
  ONE_TOPIC_MUST_BE_SELECTED:
    'Impossible de créer un noeud. Un noeud parent doit être sélectionné au préalable.',
  ONLY_ONE_TOPIC_MUST_BE_SELECTED_COLLAPSE:
    'Un noeud enfant ne peut pas être réduit. Un noeud doit être sélectionné.',
  SAVE_COULD_NOT_BE_COMPLETED: 'Enregistrement impossible. Essayer ultérieurement.',
  MAIN_TOPIC: 'Noeud titre principal',
  SUB_TOPIC: 'Noeud sous-titre',
  ISOLATED_TOPIC: 'Noeud isolé',
  CENTRAL_TOPIC: 'Noeud racine',
  ENTITIES_COULD_NOT_BE_DELETED:
    "Impossible d'effacer un noeud ou une relation. Au moins un objet de la carte doit être sélectionné.",
  CLIPBOARD_IS_EMPTY: 'Rien à copier. Presse-papier vide.',
  CENTRAL_TOPIC_CAN_NOT_BE_DELETED: 'Le noeud racine ne peut pas être effacé.',
  CENTRAL_TOPIC_CAN_NOT_HAVE_BOUNDARY: 'Le noeud racine ne peut pas avoir de contour.',
  RELATIONSHIP_COULD_NOT_BE_CREATED:
    'Impossible de créer relation. Un noeud parent doit être sélectionné au préalable.',
  SESSION_EXPIRED: 'Votre session a expiré, veuillez vous reconnecter.',
  CENTRAL_TOPIC_CONNECTION_STYLE_CAN_NOT_BE_CHANGED:
    'Le style de connexion ne peut pas être modifié pour le sujet central.',
  CENTRAL_TOPIC_STYLE_CAN_NOT_BE_CHANGED:
    'Le sujet central ne peut pas être changé en style de ligne.',
  TAB_TO_CREATE_CHILD: 'pour créer un enfant',
  ENTER_TO_CREATE_SIBLING: 'pour créer un frère',
  PLUS_TOOLTIP_CREATE_CHILD: 'Créer un noeud enfant',
  PLUS_TOOLTIP_CREATE_SIBLING: 'Créer un noeud frère',
  TOPIC_WIDTH_TOOLTIP:
    'Faites glisser pour changer la largeur. Double-cliquez pour une largeur automatique.',
  LINK: 'Lien',
  MAP_LINK: 'Carte mentale',
  NOTE: 'Note',
  DELETE_STICKY_NOTE: 'Supprimer le pense-bête',
  TASK_PRIORITY: 'Priorité',
  TASK_DUE: 'Échéance',
  TASK_OVERDUE: 'En retard',
  TASK_PROGRESS_IS_DERIVED: 'La progression de ce sujet est calculée à partir de ses sous-sujets.',
};

export default FR;
