// The map each chapter starts from, as in ../maps.mjs.
export const title = 'New website';

/** The chapters with a map of their own. */
export const titles = {
  what: 'Trip to Japan',
  study: 'Biology exam',
  project: 'Marketing plan',
  meeting: 'Weekly meeting notes',
};

export const buildMaps = (word) => {
  let id = 1;
  const topic = (text, order, children = [], inner = '') => {
    id += 1;
    return `<topic id="${id}" text="${word(text)}" order="${order}" position="0,0">${inner}${children.map((child, i) => child(i)).join('')}</topic>`;
  };
  const leaf = (text, inner) => (order) => topic(text, order, [], inner);
  const progress = (value) => `<task progress="${value}"/>`;
  const map = (branches, theme, name = title) => {
    id = 1;
    return `<map version="tango" theme="${theme}" layout="mindmap"><topic central="true" text="${word(name)}" id="1">${branches.map((branch, i) => branch(i)).join('')}</topic></map>`;
  };
  const branch = (text, leaves) => (order) => topic(text, order, leaves);

  const plan = (theme, { tasks = false } = {}) =>
    map(
      [
        branch('Design', [
          leaf('Logo', tasks ? progress(0) : ''),
          leaf('Colours', tasks ? progress(100) : ''),
          leaf('Photos', tasks ? progress(50) : ''),
        ]),
        branch('Content', [leaf('Home page'), leaf('Blog')]),
        branch('Launch', [leaf('Newsletter'), leaf('Testing')]),
      ],
      theme,
    );

  return {
    what: map(
      [
        branch('Cities', [leaf('Tokyo'), leaf('Kyoto')]),
        branch('Packing', [leaf('Passport'), leaf('Rail pass')]),
        branch('Food', [leaf('Ramen'), leaf('Sushi')]),
      ],
      'prism',
      titles.what,
    ),
    study: map(
      [
        branch('Cells', [leaf('Nucleus'), leaf('Membrane')]),
        branch('Genetics', [leaf('DNA'), leaf('Genes')]),
        branch('Plants', [leaf('Roots'), leaf('Leaves')]),
      ],
      'sunrise',
      titles.study,
    ),
    project: map(
      [
        branch('Channels', [
          leaf('Newsletter', progress(100)),
          leaf('Video', progress(50)),
          leaf('Blog', progress(0)),
        ]),
        branch('Audience', [leaf('Students'), leaf('Teachers')]),
        branch('Dates', [leaf('Launch in May')]),
      ],
      'ocean',
      titles.project,
    ),
    meeting: map(
      [
        branch('Next steps', [
          leaf('Call the printer', progress(50)),
          leaf('Book the room', progress(100)),
        ]),
        branch('Decisions', [leaf('New logo'), leaf('Launch in May')]),
        branch('Questions', [leaf('Who tests it?')]),
      ],
      'prism',
      titles.meeting,
    ),
    start: map([], 'prism'),
    import: plan('prism'),
    fast: plan('prism', { tasks: true }),
    views: plan('ocean', { tasks: true }),
    together: plan('ocean', { tasks: true }),
  };
};

/** The same map as a FreeMind file: what the import chapter opens. */
export const freeMindFile = (word) => {
  const node = (text, children = []) => `<node TEXT="${word(text)}">${children.join('')}</node>`;
  return `<map version="1.0.1">${node(title, [
    node('Design', [node('Logo'), node('Colours'), node('Photos')]),
    node('Content', [node('Home page'), node('Blog')]),
    node('Launch', [node('Newsletter'), node('Testing')]),
  ])}</map>`;
};
