// The map each chapter starts from. The chapters record on their own, in parallel, so each one
// starts where the previous one left the map.
export const title = 'Trip to Japan';

export const buildMaps = (word) => {
  const topic = (id, text, order, children = [], inner = '', attrs = '') =>
    `<topic id="${id}" text="${word(text)}" order="${order}" position="0,0" ${attrs}>${inner}${children.join('')}</topic>`;
  const map = (children, { theme = 'prism', extra = '' } = {}) =>
    `<map version="tango" theme="${theme}" layout="mindmap"><topic central="true" text="${word('Trip to Japan')}" id="1">${children.join('')}</topic>${extra}</map>`;

  const cities = (extra = []) =>
    topic(2, 'Cities', 0, [topic(3, 'Tokyo', 0), topic(4, 'Kyoto', 1), ...extra]);

  /** `loose`: Osaka is still under Food, where the "organise" chapter finds it. */
  const plan = (options = {}, { loose = false, icon = '', packed = '' } = {}) =>
    map(
      [
        cities(loose ? [] : [topic(5, 'Osaka', 2)]),
        topic(
          6,
          'Food',
          2,
          [topic(7, 'Ramen', 0), topic(8, 'Sushi', 1), ...(loose ? [topic(5, 'Osaka', 2)] : [])],
          icon,
        ),
        topic(9, loose ? 'Money' : 'Budget', 1, [topic(10, 'Flights', 0), topic(11, 'Hotels', 1)]),
        topic(12, 'Packing', 3, [topic(13, 'Passport', 0, [], packed), topic(14, 'Rail pass', 1)]),
      ],
      options,
    );

  return {
    create: map([]),
    ideas: map([]),
    organise: plan({}, { loose: true }),
    style: plan(),
    details: plan({ theme: 'sunrise' }, { icon: '<eicon id="🍜"/>' }),
    views: plan(
      { theme: 'sunrise' },
      { icon: '<eicon id="🍜"/>', packed: '<task progress="50"/>' },
    ),
    share: plan(
      { theme: 'sunrise' },
      { icon: '<eicon id="🍜"/>', packed: '<task progress="50"/>' },
    ),
  };
};
