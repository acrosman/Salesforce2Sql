/* global $ */
// Initial interface setup using jQuery (since it's around from bootstrap anyway).
$.when($.ready).then(() => {
  // Get the current application preferences.
  window.api.send('get_preferences');

  // Hide the places for handling responses until we have some.
  $('#org-status').hide();
  $('#results-table-wrapper').hide();
  $('#results-object-viewer-wrapper').hide();

  // Setup next buttons.
  $('button.btn-next').on('click', (event) => {
    event.preventDefault();
    const tab = $(event.target).data('next');
    $(tab).tab('show');
  });

  // Setup prev buttons.
  $('button.btn-prev').on('click', (event) => {
    event.preventDefault();
    const tab = $(event.target).data('prev');
    $(tab).tab('show');
  });

  // Setup Find button.
  $('#btn-find-in-page').on('click', (event) => {
    event.preventDefault();
    let searchDir;
    // Get the search
    const searchText = $('#find-in-page-text').val().trim();

    // Trigger the search if text was provided.
    if (searchText) {
      // Set direction.
      searchDir = 'forward';
      if ($('#chk-find-direction').prop('checked')) {
        searchDir = 'back';
      }

      window.api.send('find_text', {
        text: searchText,
        direction: searchDir,
      });
    }
  });

  // Show the OAuth login details by default.
  // DEPRECATED(password-login): remove the password wrapper toggle when #290 is
  // done and always show the OAuth details.
  $('#login-password-wrapper').hide();
  $('#login-oauth-wrapper').show();

  // Setup Object Select All
  $('#btn-select-all-objects').on('click', (event) => {
    event.preventDefault();
    $('#results-table input[type=checkbox]').prop('checked', true);
  });

  // Setup Object Deselect All
  $('#btn-deselect-all-objects').on('click', (event) => {
    event.preventDefault();
    $('#results-table input[type=checkbox]').prop('checked', false);
  });

  // Hide loader.
  $('#loader-indicator').hide();
});

// ============= Helpers ==============
// Simple find and replace of text based on selector.
const replaceText = (selector, text) => {
  const element = document.getElementById(selector);
  if (element) element.innerText = text;
};

// Escapes HTML tags that may be headed to the log messages.
const escapeHTML = (html) => {
  const escape = document.createElement('textarea');
  escape.textContent = html;
  return escape.innerHTML;
};

/**
 * Displays an object as JSON in the raw response section of the interface.
 * @param {Object} responseObject The JSForce response object.
 */
const displayRawResponse = (responseObject) => {
  $('#raw-response').jsonViewer(responseObject, {
    collapsed: true,
    rootCollapsable: false,
    withQuotes: true,
    withLinks: true,
  });
};

/**
 * Log a message to the console.
 * @param {String} context The part of the system that generated the message.
 * @param {String} importance The level of importance of the message.
 * @param {String} message The message to display.
 * @param {*} data Raw data to display in JSON viewer.
 */
function logMessage(context, importance, message, data) {
  // Create elements for display.
  const logTable = document.getElementById('consoleMessageTable');
  const row = logTable.insertRow(1);
  const mesImportance = document.createElement('td');
  const mesContext = document.createElement('td');
  const mesText = document.createElement('td');
  const mesData = document.createElement('td');

  // Add Classes.
  mesText.setAttribute('class', 'console-message');
  mesData.setAttribute('class', 'console-raw-data');

  // Set the row highlights as needed.
  switch (importance.toLowerCase()) {
    case 'error':
      row.className += 'table-danger';
      break;
    case 'warning':
    case 'warn':
      row.className += 'table-warning';
      break;
    case 'success':
      row.className += 'table-success';
      break;
    default:
      break;
  }

  // Add Text
  mesContext.innerHTML = context;
  mesImportance.innerHTML = importance;
  mesText.innerHTML = escapeHTML(message);

  // Attach Elements
  row.appendChild(mesImportance);
  row.appendChild(mesContext);
  row.appendChild(mesText);
  row.appendChild(mesData);

  if (data) {
    displayRawResponse(data);
    $(mesData).jsonViewer(data, {
      collapsed: true,
      rootCollapsable: false,
      withQuotes: true,
      withLinks: true,
    });
  }
}

/**
 * Returns the user name for the OrgId provided if in connection list, otherwise blank.
 * @param {String} orgId OrgId from org in connection select
 * @returns User name for requested org
 */
function fetchOrgUser(orgId) {
  const activeUser = document.getElementById('active-org-user');
  const activeUserText = activeUser
    ? (activeUser.innerText || activeUser.textContent || '')
    : '';

  if (activeUserText.trim() !== '') {
    return activeUserText;
  }

  const orgRecord = document.getElementById(`sforg-${orgId}`);
  if (orgRecord === null) {
    return '';
  }
  return orgRecord.text;
}

/**
 * From a DOM element containing table rows to extract a column from.
 * @param {domElement} ele A dom element containing table rows.
 * @param {Integer} columnIndex The integer of the column to extract.
 * @returns An array of table cells (td) from requested column.
 */
function getTableColumn(ele, columnIndex) {
  const col = [];
  const rows = ele.getElementsByTagName('tr');

  for (let i = 0; i < rows.length; i += 1) {
    col.push(rows[i].cells[columnIndex]);
  }

  return col;
}

/**
 * Sort the Object table by column. Uses a decorate, sort, un-decorate approach.
 * @param {String} sortProperty The name of the property to sort the data by.
 * @param {String} direction The sorting direction: ASC or DESC.
 * @param {String} orgId The Id of the org whose objects are being sorted.
 */
function sortObjectTable(sortProperty, direction = 'ASC', orgId = '') {
  const table = document.getElementById('results-table');
  const tableBody = table.getElementsByTagName('tbody')[0];
  const dir = direction.toUpperCase();
  const sortData = [];
  const renderData = [];
  const selected = [];

  // Extract the table's Select cells.
  const column = getTableColumn(tableBody, 0);

  // Build a list to sort keyed by the property in question.
  column.forEach((cell) => {
    const rowData = JSON.parse(cell.dataset.rowData);
    if (cell.firstChild.checked) {
      selected.push(rowData.name);
    }
    // For the named properties, we just use those.
    if (sortProperty !== 'Select') {
      sortData.push([rowData[sortProperty], rowData]);
    } else {
      // For the select we need the checked status, which is now
      // membership in the selected list.
      sortData.push([selected.includes(rowData.name), rowData]);
    }
  });

  // Pre-sort the selected list incase we need it in a sec.
  selected.sort();

  // Sort the list.
  sortData.sort((a, b) => {
    // Assume everything is equal.
    let order = 0;
    // For the non-selects we just sort by the first array element.
    if (sortProperty !== 'Select') {
      if (a[0] > b[0]) {
        order = 1;
      }
      if (a[0] < b[0]) {
        order = -1;
      }
    } else {
      // For the selects, we sort by the first array element, and the name.
      // When a is checked and b is not, a wins.
      if (a[0] && !b[0]) {
        order = 1;
      }
      // When a is checked and a is not, b wins.
      if (!a[0] && b[0]) {
        order = -1;
      }
      // When both are checked or unchecked, name sort.
      if ((a[0] && b[0]) || (!a[0] && !b[0])) {
        if (a[1].name < b[1].name) {
          order = 1;
        }
        if (a[1].name > b[1].name) {
          order = -1;
        }
      }
    }
    return order;
  });

  if (dir === 'DESC') {
    sortData.reverse();
  }

  // Un-decorate the list for rendering.
  sortData.forEach((row) => {
    renderData.push(row[1]);
  });

  // Trigger re-render of the table.
  // This is a circular reference so no lint error for you.
  // eslint-disable-next-line no-use-before-define
  displayObjectList(orgId, renderData, selected, true, sortProperty, dir);
}

/**
 * Attaches the DOM element for a table header element attached an existing table.
 * @param {Object} headerRow The DOM element to attach the new header to.
 * @param {String} labelText The text for the element.
 * @param {String} scope The scope attribute to use for the element, defaults to col.
 * @returns The new header element created.
 */
const generateTableHeader = (headerRow, labelText, scope = 'col') => {
  const newHeader = document.createElement('th');
  newHeader.setAttribute('scope', scope);
  const textNode = document.createTextNode(labelText);
  newHeader.appendChild(textNode);
  headerRow.appendChild(newHeader);
  return newHeader;
};

/**
 * Attaches a new table cell to an existing row.
 * @param {Object} tableRow The DOM element to attach the new element to.
 * @param {object} content The content to put in the cell.
 * @param {boolean} isText Defines if the content should be treated as text or a sub-element.
 * @param {Integer} position The index to insert to new cell. Default -1 appends to the end.
 */
const generateTableCell = (tableRow, content, isText = true, position = -1) => {
  let contentNode;

  // Create the content of the cell as text or a DOM element.
  if (isText) {
    contentNode = document.createTextNode(content);
  } else {
    contentNode = content;
  }
  const cellNode = document.createElement('td');
  cellNode.appendChild(contentNode);

  // Add the new cell to the row using position if given.
  if (position === -1) {
    tableRow.appendChild(cellNode);
  } else {
    tableRow.insertBefore(cellNode, tableRow.children[position]);
  }

  return cellNode;
};

const showLoader = (message) => {
  $('#loader-indicator .loader-message').text(message);
  $('#loader-indicator').show();
  $('#message-wrapper').hide();
};

const hideLoader = () => {
  $('#loader-indicator').hide();
  $('#message-wrapper').show();
};

const updateMessage = (message) => {
  $('#message-wrapper').show();
  const messageArea = document.getElementById('results-message-only');
  messageArea.innerText = message;
};

/**
 * Displays an object in the results-object-viewer section of the interface using JSONViewer.
 *
 * @param {Object} data The object to display, object must contain message and response attributes.
 */
const refreshObjectDisplay = (data) => {
  showLoader('Refreshing database schema display');
  $('#results-object-viewer-wrapper .results-summary h3').text(data.message);

  // When this is displaying a describe add a little helpful summary.
  if (Object.prototype.hasOwnProperty.call(data, 'response.fields')) {
    $('#results-object-viewer-wrapper .results-summary p').text(
      `Found ${data.response.fields.length} fields and ${data.response.recordTypeInfos.length} record types.`,
    );
  } else {
    $('#results-object-viewer-wrapper .results-summary p').text('');
  }

  $('#results-object-viewer').jsonViewer(data.response, {
    collapsed: true,
    rootCollapsable: false,
    withQuotes: true,
    withLinks: true,
  });
  hideLoader();
};

// =============== Interface Setup ===================
// This section should steadily replace the Jquery at the top of the page.

Array.from(document.getElementsByClassName('sqlite3-wrapper')).forEach((btn) => {
  btn.style.display = 'none';
});
/**
 * Setup the handlers for the server select radios.
 */
document.getElementsByName('db-radio-selectors').forEach((el) => {
  el.addEventListener('change', (event) => {
    if (event.target.id === 'db-sqlite') {
      Array.from(document.getElementsByClassName('db-info-wrapper')).forEach((btn) => {
        btn.style.display = 'none';
      });
      Array.from(document.getElementsByClassName('sqlite3-wrapper')).forEach((btn) => {
        btn.style.display = 'block';
      });
    } else {
      Array.from(document.getElementsByClassName('db-info-wrapper')).forEach((btn) => {
        btn.style.display = 'block';
      });
      Array.from(document.getElementsByClassName('sqlite3-wrapper')).forEach((btn) => {
        btn.style.display = 'none';
      });
    }
  });
});

// ================ Response Handlers =================

/**
 * Handles interface adjustments after login is complete.
 * @param {*} responseData The data sent from the main process.
 */
// True once the External Client App client ID and secret are saved.
let oauthConfigured = false;

/**
 * Checks that a URL is an HTTPS Salesforce My Domain login URL, which OAuth
 * with External Client Apps requires.
 * @param {string} url The login URL entered by the user.
 * @returns {boolean} True for a My Domain URL.
 */
const isMyDomainUrl = (url) => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' && parsed.hostname.endsWith('.my.salesforce.com');
  } catch (err) {
    return false;
  }
};

/**
 * Shows a warning inside the login window.
 * @param {string} message The text to show.
 */
const showLoginModalMessage = (message) => {
  $('#login-modal-message').removeClass('d-none').text(message);
};

/**
 * Updates the OAuth setup status, and disables Connect while OAuth is selected
 * but not yet set up.
 */
const updateLoginControls = () => {
  const modeRadio = document.querySelector('input[type=radio][name="sfconnect-radio-selectors"]:checked');
  const isOAuth = !modeRadio || modeRadio.value === 'oauth';

  replaceText('oauth-config-status', oauthConfigured
    ? 'OAuth client credentials are configured and ready to use.'
    : 'OAuth is not set up. Enter the External Client App client ID and secret in Preferences before connecting.');

  // Show missing setup as an error, not plain status text.
  const status = document.getElementById('oauth-config-status');
  if (status) {
    status.classList.toggle('alert', !oauthConfigured);
    status.classList.toggle('alert-danger', !oauthConfigured);
    if (oauthConfigured) {
      status.removeAttribute('role');
    } else {
      status.setAttribute('role', 'alert');
    }
  }
  $('#login-trigger').prop('disabled', isOAuth && !oauthConfigured);
};

// Setup login radio behaviors.
// DEPRECATED(password-login): remove the radio toggle when #290 is done.
document.getElementsByName('sfconnect-radio-selectors').forEach((el) => {
  el.addEventListener('change', (event) => {
    $('#login-modal-message').addClass('d-none').text('');
    const urlField = document.getElementById('login-url');
    if (event.target.value === 'oauth') {
      $('#login-password-wrapper').hide();
      $('#login-oauth-wrapper').show();
      // login/test URLs don't work with OAuth, so don't carry them over.
      if (!isMyDomainUrl(urlField.value)) {
        urlField.value = '';
      }
    } else {
      $('#login-password-wrapper').show();
      $('#login-oauth-wrapper').hide();
      if (urlField.value.trim() === '') {
        urlField.value = 'https://login.salesforce.com';
      }
    }
    updateLoginControls();
  });
});

// Refresh the OAuth setup status each time the login window opens, in case
// Preferences changed since the last check.
document.getElementById('loginModal').addEventListener('show.bs.modal', () => {
  window.api.send('get_preferences');
});

const handleLogin = (responseData) => {
  const activeUser = responseData.request?.username || responseData.response?.username || 'Authenticated User';

  // Shuffle what's shown. Only one connection is allowed at a time, so hide
  // the new connection button until the user logs out.
  document.getElementById('org-status').style.display = 'block';
  document.getElementById('btn-new-connection').style.display = 'none';
  replaceText('active-org-user', activeUser);
  replaceText('active-org-id', responseData.response.organizationId || 'Connected');
  replaceText('login-response-message', responseData.message);

  // Enable the button to fetch object list.
  $('#btn-fetch-objects').prop('disabled', false);
};

/**
 * Displays the list of objects from a Global describe query.
 * @param {String} orgId The Id for the org queried.
 * @param {Object} sObjectData The results from JSForce to display.
 * @param {Array} selected The list of objects to set as selected.
 * @param {boolean} sorted When true, the list will be rendered in the order provided,
 *  otherwise it will sort selected first.
 * @param {String} sortedColumn The name of the column the data is sorted by to set label.
 */
const displayObjectList = (orgId, sObjectData, selected, sorted = false, sortedColumn = 'Select', sortedDirection = 'ASC') => {
  // Define  columns to display.
  const displayColumns = [
    'label',
    'name',
  ];

  const orgUser = fetchOrgUser(orgId);
  updateMessage(`Object List Retrieved for ${orgUser}`);

  // Display area.
  // @todo: remove jquery use.
  $('#results-table-wrapper').show();
  $('#results-object-viewer-wrapper').hide();
  $('#results-summary-count').text('Loading objects...');

  // Get the table.
  const resultsTable = document.getElementById('results-table');

  // Clear existing table.
  while (resultsTable.firstChild) {
    resultsTable.removeChild(resultsTable.lastChild);
  }

  // Create the header row for the table.
  const tHead = document.createElement('thead');
  const headRow = document.createElement('tr');
  headRow.setAttribute('class', 'table-primary');

  // Add the header
  let th;
  let nextSort = 'ASC';

  // First add the column for the select boxes.
  th = generateTableHeader(headRow, 'Select');
  if (sortedColumn === 'Select') {
    th.dataset.sortDirection = sortedDirection;
    if (sortedDirection === 'ASC') {
      th.classList.add('bi', 'bi-arrow-down');
      th.ariaLabel = 'Select sorted selected first';
      nextSort = 'DESC';
    } else {
      th.classList.add('bi', 'bi-arrow-up');
      th.ariaLabel = 'Select sorted selected last';
    }
  }

  // Since we go on to use nextSort in the loop below the reference
  // that gets passed here would be bad, so switch back to actual string.
  if (nextSort === 'DESC') {
    th.addEventListener('click', () => {
      sortObjectTable('Select', 'DESC', orgId);
    });
  } else {
    th.addEventListener('click', () => {
      sortObjectTable('Select', 'ASC', orgId);
    });
  }

  // Add all other columns.
  for (let i = 0; i < displayColumns.length; i += 1) {
    nextSort = 'ASC';
    th = generateTableHeader(headRow, displayColumns[i]);
    if (sortedColumn === displayColumns[i]) {
      th.dataset.sortDirection = sortedDirection;
      if (sortedDirection === 'ASC') {
        th.classList.add('bi', 'bi-arrow-up');
        th.ariaLabel = `${displayColumns[i]} sorted ascending.`;
        nextSort = 'DESC';
      } else {
        th.classList.add('bi', 'bi-arrow-down');
        th.ariaLabel = `${displayColumns[i]} sorted descending.`;
      }
    }

    // Yes, this looks odd, but it makes the linter happy. Which is good
    // cause it's easy to make a confusing error here and pass the last
    // value instead of the current value.
    if (nextSort === 'DESC') {
      th.addEventListener('click', () => {
        sortObjectTable(displayColumns[i], 'DESC', orgId);
      });
    } else {
      th.addEventListener('click', () => {
        sortObjectTable(displayColumns[i], 'ASC', orgId);
      });
    }
  }

  tHead.appendChild(headRow);
  resultsTable.appendChild(tHead);

  // Add the data in two passes: recommended objects for selection, then all the others.
  // Gives us a default sort in O(n).
  let dataRow;
  const tBody = document.createElement('tbody');
  const displayed = [];
  let checkCell;
  let selectCell;
  let objCount = 0;

  // If not sorted yet, run a pass to rendered selected objects first
  if (!sorted) {
    sObjectData.forEach((sobj) => {
      const { name } = sobj;
      if (selected.includes(name)) {
        displayed.push(sobj.name);
        dataRow = document.createElement('tr');

        // Generate a checkbox
        checkCell = document.createElement('input');
        checkCell.type = 'checkbox';
        checkCell.checked = true;
        checkCell.dataset.objectName = sobj.name;
        selectCell = generateTableCell(dataRow, checkCell, false);

        // Add the details
        for (let j = 0; j < displayColumns.length; j += 1) {
          generateTableCell(dataRow, sobj[displayColumns[j]]);
        }

        // Add the data for this row to the select cell for easy access during sorting.
        selectCell.dataset.rowData = JSON.stringify(sobj);

        // Add the new row to the table body.
        tBody.appendChild(dataRow);
        objCount += 1;
      }
    });
  }

  // Render all objects not already on the list. If the list is sorted this will be
  // all objects. If the list is unsorted the selected objects were already rendered.
  sObjectData.forEach((sobj) => {
    if (!displayed.includes(sobj.name) && sobj.createable) {
      dataRow = document.createElement('tr');

      // Generate a checkbox
      checkCell = document.createElement('input');
      checkCell.type = 'checkbox';
      checkCell.dataset.objectName = sobj.name;
      checkCell.checked = selected.includes(sobj.name);
      selectCell = generateTableCell(dataRow, checkCell, false);
      // Add the details
      for (let j = 0; j < displayColumns.length; j += 1) {
        generateTableCell(dataRow, sobj[displayColumns[j]]);
      }

      // Add the data for this row to the select cell for easy access during sorting.
      selectCell.dataset.rowData = JSON.stringify(sobj);

      // Add to the end of the table.
      tBody.appendChild(dataRow);
      objCount += 1;
    }
  });

  // Add the whole table body to the table itself.
  resultsTable.appendChild(tBody);

  $('#results-summary-count').text(`Your org contains ${objCount} creatable objects`);

  // Enable the button to fetch object list.
  $('#btn-fetch-details').prop('disabled', false);

  // Interface update complete, hide the loader.
  hideLoader();
};

/**
 * Displays the drafted schema in the JSONViewer
 * @param {String} orgId The org ID for the schema.
 * @param {*} schema the built-out schema from main thread.
 */
const displayDraftSchema = (orgId, schema) => {
  showLoader('All objects loaded, refreshing display');

  refreshObjectDisplay({
    message: 'Proposed Database Schema',
    response: schema,
  });

  // If we know the org user, show it, otherwise assume this was loaded locally.
  let orgUser = fetchOrgUser(orgId);
  if (orgUser === '') {
    orgUser = 'local file';
  }
  updateMessage(`Proposed schema from ${orgUser} ready for review.`);

  $('#btn-generate-schema').prop('disabled', false);
  $('#btn-save-sf-schema').prop('disabled', false);
  $('#nav-schema-tab').tab('show');
  hideLoader();
};

/**
 * Handles follow up when database creation process completes.
 * @param {*} data The result details.
 */
const handleDatabaseFinish = (data) => {
  // Check each table to see if it succeeded
  const hasResponses = Object.prototype.hasOwnProperty.call(data, 'response');
  // When the build itself fails there are no tables to check.
  let fullSuccess = data.status !== false;
  let hasFailure = false;
  let fullFailure = !hasResponses;
  const tables = Object.getOwnPropertyNames(data.responses);
  tables.forEach((table) => {
    fullSuccess = data.responses[table] && fullSuccess;
    hasFailure = !data.responses[table] || hasFailure;
    fullFailure = !data.responses[table] && fullFailure;
  });

  logMessage('Database', 'Info', 'Database generation complete.', data);

  if (fullSuccess) {
    updateMessage('Database creation complete, all tables created');
  } else if (fullFailure) {
    updateMessage('Error creating database tables, all tables failed');
  } else {
    updateMessage('Database creation process complete, some tables had error. Review logs for more details');
  }

  // @todo remove jquery.
  $('#btn-save-sql-schema').prop('disabled', false);

  hideLoader();
};

/**
 * Handles response from sqlite3 file path.
 * @param {string} filePath The path selected.
 */
const updateSqlite3Path = (filePath) => {
  document.getElementById('db-sqlite3-path').value = filePath;
};

// ========= Messages to the main process ===============
// Login
document.getElementById('login-trigger').addEventListener('click', () => {
  const modeRadio = document.querySelector('input[type=radio][name="sfconnect-radio-selectors"]:checked');
  // DEPRECATED(password-login): when #290 is done, always use 'oauth' and drop the
  // username, password, and token fields from the payload.
  const mode = modeRadio ? modeRadio.value : 'oauth';
  const url = document.getElementById('login-url').value.trim();
  $('#login-modal-message').addClass('d-none').text('');

  // Refuse to start OAuth until the External Client App is set up and a My
  // Domain URL is entered.
  if (mode === 'oauth') {
    if (!oauthConfigured) {
      showLoginModalMessage('OAuth is not set up yet. Enter your External Client App client ID and secret in Preferences, then try again.');
      return;
    }
    if (!isMyDomainUrl(url)) {
      showLoginModalMessage('OAuth requires your My Domain URL, for example https://yourcompany.my.salesforce.com. https://login.salesforce.com and https://test.salesforce.com can\'t be used with OAuth and External Client Apps.');
      return;
    }
  }

  showLoader(mode === 'oauth' ? 'Waiting for browser sign-in…' : 'Attempting Login');
  window.api.send('sf_login', {
    mode,
    username: document.getElementById('login-username').value,
    password: document.getElementById('login-password').value,
    token: document.getElementById('login-token').value,
    url,
  });
});

// Logout
document.getElementById('logout-trigger').addEventListener('click', () => {
  window.api.send('sf_logout', {});
  document.getElementById('org-status').style.display = 'none';
  document.getElementById('btn-new-connection').style.display = '';
  replaceText('active-org-user', '');
  replaceText('active-org-id', '');
  replaceText('login-response-message', '');
  $('#btn-fetch-objects').prop('disabled', true);
  $('#btn-fetch-details').prop('disabled', true);
});

// Fetch Org Objects
document.getElementById('btn-fetch-objects').addEventListener('click', () => {
  showLoader('Loading Object List');
  window.api.send('sf_describeGlobal', {});
});

// Fetch Object Field lists
document.getElementById('btn-fetch-details').addEventListener('click', () => {
  const activeCheckboxes = document.querySelectorAll('input[type=checkbox]:checked');
  const selectedObjects = [];
  for (let i = 0; i < activeCheckboxes.length; i += 1) {
    selectedObjects.push(activeCheckboxes[i].dataset.objectName);
  }
  showLoader('Loading Object Fields');
  window.api.send('sf_getObjectFields', {
    objects: selectedObjects,
  });
});

// Build database (including database connection)
document.getElementById('schema-trigger').addEventListener('click', () => {
  const dbTypes = document.getElementsByName('db-radio-selectors');
  let dbType;
  for (let i = 0; i < dbTypes.length; i += 1) {
    if (dbTypes[i].checked) {
      dbType = dbTypes[i].value;
      break;
    }
  }

  if (document.getElementById('db-name').value === '' && dbType !== 'sqlite3') {
    updateMessage('Database name is required to attempt creation.');
  } else {
    showLoader('Creating Database Tables');

    window.api.send('knex_schema', {
      type: dbType,
      host: document.getElementById('db-host').value,
      port: document.getElementById('db-port').value,
      username: document.getElementById('db-username').value,
      password: document.getElementById('db-password').value,
      dbname: document.getElementById('db-name').value,
      timeout: document.getElementById('db-timeout').value,
      overwrite: document.getElementById('db-overwrite').checked,
      fileName: document.getElementById('db-sqlite3-path').value,
    });
  }
});

// Save the database create statement to a file.
document.getElementById('btn-save-sql-schema').addEventListener('click', () => {
  const dbTypes = document.getElementsByName('db-radio-selectors');
  let dbType;
  for (let i = 0; i < dbTypes.length; i += 1) {
    if (dbTypes[i].checked) {
      dbType = dbTypes[i].value;
      break;
    }
  }
  window.api.send('save_ddl_sql', {
    type: dbType,
    host: document.getElementById('db-host').value,
    username: document.getElementById('db-username').value,
    password: document.getElementById('db-password').value,
    dbname: document.getElementById('db-name').value,
    overwrite: document.getElementById('db-overwrite').checked,
  });
});

// Add Trigger schema save process.
document.getElementById('btn-save-sf-schema').addEventListener('click', () => {
  window.api.send('save_schema');
});

// Add trigger for load schema process.
document.getElementById('btn-load-sf-schema').addEventListener('click', () => {
  window.api.send('load_schema');
});

// Add trigger for setting sqlite3 file path.
document.getElementById('btn-sqlite3-file').addEventListener('click', () => {
  window.api.send('select_sqlite3_location');
});

// ===== Response handlers from IPC Messages to render context ======
// Login response.
window.api.receive('response_login', (data) => {
  hideLoader();
  replaceText('login-response-message', data.message);

  if (data.status) {
    logMessage('Salesforce', 'Success', data.message, data.response);
    updateMessage('Login Successful');
    handleLogin(data, data.status);

    if (window.bootstrap && window.bootstrap.Modal) {
      const modalElement = document.getElementById('loginModal');
      const modal = window.bootstrap.Modal.getOrCreateInstance(modalElement);
      modal.hide();
    }
  } else {
    logMessage('Salesforce', 'Error', data.message, data.response);
    displayRawResponse(data);
    updateMessage('Login Error');
    $('#login-modal-message').removeClass('d-none').text(data.response || data.message);
  }
});

// Logout Response.
window.api.receive('response_logout', (data) => {
  hideLoader();
  logMessage('Salesforce', 'Info', 'Log out complete', data);
  updateMessage('Salesforce connection removed.');
  document.getElementById('org-status').style.display = 'none';
});

// Generic Response.
window.api.receive('response_error', (data) => {
  hideLoader();
  logMessage(data.message, 'Error', data.response, data);
});

// Response after building database
window.api.receive('response_db_generated', (data) => {
  handleDatabaseFinish(data);
});

// Response after saving Schema
window.api.receive('response_schema', (data) => {
  document.getElementById('results-object-viewer-wrapper').style.display = 'block';
  logMessage('Schema', 'Success', 'Draft schema built', data);
  displayDraftSchema(data.request?.org, data.response.schema);
});

// Response after selecting Sqlite3 file
window.api.receive('response_sqlite3_file', (data) => {
  logMessage('Schema', 'Success', 'Selected file location', data);
  updateSqlite3Path(data.response.filePath);
});

// List Objects From Global Describe.
window.api.receive('response_list_objects', (data) => {
  document.getElementById('results-table-wrapper').style.display = 'block';
  if (data.status) {
    logMessage('Salesforce', 'Info', `Retrieved ${data.response.sobjects.length} SObjects from Salesforce`, data);
    displayObjectList(
      data.request?.org,
      data.response.sobjects,
      data.response.recommended,
    );
  } else {
    logMessage('Salesforce', 'Error', 'Error while retrieving object listing.', data);
  }
});

// Process a log message.
window.api.receive('log_message', (data) => {
  logMessage(data.sender, data.channel, data.message);
});

// Respond to updates to the preferences.
window.api.receive('current_preferences', (data) => {
  // Update the theme:
  const cssPath = `../node_modules/bootswatch/dist/${data.theme.toLowerCase()}/bootstrap.min.css`;
  document.getElementById('css-theme-link').href = cssPath;

  oauthConfigured = Boolean(data.oauth?.hasCredentials);
  updateLoginControls();
});

// Start the find process by activating the controls and scrolling there.
window.api.receive('start_find', () => {
  const findBox = document.getElementById('find-in-page-text');
  findBox.scrollIntoView();
  findBox.focus();
});

// Update the current loader message.
window.api.receive('update_loader', (data) => {
  showLoader(data.message);
});
