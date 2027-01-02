const fs = require('fs');
const electron = require('electron');
const jsforce = require('jsforce');
const oauth = require('../sf_oauth');

// The actual module we're testing.
const sfcalls = require('../sf_calls');

// Provide a basic test of public elements of the module.
test('Validate exports', () => {
  // Validate the main elements of the library are here.
  expect(sfcalls).toHaveProperty('handlers');
  expect(sfcalls).toHaveProperty('setwindow');
  expect(sfcalls).toHaveProperty('setPreferences');

  // Validate the handlers list is correct.
  const handlerList = [
    'knex_schema',
    'load_schema',
    'log_message',
    'save_ddl_sql',
    'save_schema',
    'sf_describeGlobal',
    'sf_getObjectFields',
    'sf_login',
    'sf_logout',
  ];
  for (let i = 0; i < handlerList.length; i += 1) {
    expect(sfcalls.handlers).toHaveProperty(handlerList[i]);
  }
});

// There are a series of internal values for the module. Ensure they are there.
// Several are assumed and leveraged in later tests.
test('Validate existence of assumed internals', () => {
  // Checking the existing of the four main variables.
  expect(sfcalls.__get__('activeConnection')).toBe(null);
  expect(sfcalls.__get__('proposedSchema')).toStrictEqual({});
  expect(sfcalls.__get__('mainWindow')).toBe(null);
  expect(sfcalls.__get__('preferences')).toBe(null);
  // Make sure the resolver list exists by checking one arbitrarily selected property.
  expect(sfcalls.__get__('typeResolverBases')).toHaveProperty('reference', 'reference');
});

test('Check SetWindow', () => {
  // The set window does no validation, so we cna set it to any object here.
  const myTestWindow = {
    testwindow: 1,
  };
  expect(sfcalls.__get__('mainWindow')).toBe(null);
  sfcalls.setwindow(myTestWindow);
  expect(sfcalls.__get__('mainWindow')).toHaveProperty('testwindow', 1);
});

// A sample set of Preferences for use in this test and when testing other functions that need them.
const samplePrefs = {
  theme: 'Cyborg',
  indexes: {
    externalIds: true,
    lookups: true,
    picklists: true,
  },
  picklists: {
    type: 'enum',
    unrestricted: true,
    ensureBlanks: true,
  },
  lookups: {
    type: 'char(18)',
  },
  defaults: {
    attemptSFValues: false,
    textEmptyString: false,
    suppressReadOnly: false,
  },
};

test('Check SetPreferences', () => {
  // Send an object with a set of preferences, can use again for other testing.
  expect(sfcalls.__get__('preferences')).toBe(null);
  sfcalls.setPreferences(samplePrefs);
  expect(sfcalls.__get__('preferences')).toHaveProperty('theme');
});

test('Test resolveFieldType', () => {
  // Get the current list of mapping default values.
  const defaultTypeMap = sfcalls.__get__('typeResolverBases');

  // Set with the default values above, then we'll try some variations.
  sfcalls.setPreferences(samplePrefs);
  const resolveFunction = sfcalls.__get__('resolveFieldType');
  Object.entries(defaultTypeMap).forEach((element) => {
    expect(resolveFunction(element[0])).toBe(element[1]);
  });

  // Tweak for picklists when set to be strings.
  samplePrefs.picklists.type = 'string';
  sfcalls.setPreferences(samplePrefs);
  expect(resolveFunction('picklist')).toBe('string');

  // Set Ids to be full strings instead of char(18) as needed.
  samplePrefs.lookups.type = 'varchar(255)';
  sfcalls.setPreferences(samplePrefs);
  expect(resolveFunction('reference')).toBe('string');
});

// Test the helper that pulls picklist values.
test('Test Picklist Value Extraction', () => {
  const sampleValues = [
    {
      active: true,
      defaultValue: false,
      label: 'Prospect',
      validFor: null,
      value: 'Prospect',
    },
    {
      active: true,
      defaultValue: false,
      label: 'Field with \' in it',
      validFor: null,
      value: 'Test\'s',
    },
    {
      active: true,
      defaultValue: false,
      label: 'Duplicate',
      validFor: null,
      value: 'Duplicate',
    },
    {
      active: true,
      defaultValue: false,
      label: 'Duplicate',
      validFor: null,
      value: 'Duplicate',
    },
  ];

  const extractPicklistValues = sfcalls.__get__('extractPicklistValues');
  const testResult = extractPicklistValues(sampleValues);
  expect(testResult).toHaveLength(3);
  expect(testResult[0]).toBe('Prospect');
  expect(testResult[1]).toBe('Test\'s');
  expect(testResult[2]).toBe('Duplicate');
});

test('Test schema construction for a field', (done) => {
  // Get our test function.
  const buildFields = sfcalls.__get__('buildFields');

  // Load the sample responses.
  fs.readFile('src/tests/sampleSObjectDescribes.json', (err, data) => {
    done();
    if (err) {
      throw new Error(`Unable to load sample file: ${err}`);
    }

    const sampleSchema = JSON.parse(data);
    sfcalls.setPreferences(samplePrefs);
    let testResult = buildFields(sampleSchema.Account.fields);
    expect(testResult).toHaveProperty('Id');
    expect(testResult).toHaveProperty('Id.size', 18);
    expect(testResult).toHaveProperty('Id.type', 'id');
    expect(testResult).toHaveProperty('Id.name', 'Id');
    expect(testResult).toHaveProperty('Name');
    expect(testResult).toHaveProperty('Name.size', 255);
    expect(testResult).toHaveProperty('Name.type', 'string');
    expect(testResult).toHaveProperty('Name.name', 'Name');

    testResult = buildFields(sampleSchema.Contact.fields);
    expect(testResult).toHaveProperty('Id');
    expect(testResult).toHaveProperty('Id.size', 18);
    expect(testResult).toHaveProperty('Id.type', 'id');
    expect(testResult).toHaveProperty('Id.name', 'Id');
    expect(testResult).toHaveProperty('Name');
    expect(testResult).toHaveProperty('Name.size', 255);
    expect(testResult).toHaveProperty('Name.type', 'string');
    expect(testResult).toHaveProperty('Name.name', 'Name');
  });
});

test('Test createKnexConnection', () => {
  const settings = {
    type: 'mysql',
    host: 'localhost',
    username: 'testUser',
    password: 'testPass',
    dbname: 'testDB',
    port: 3306,
    timeout: 1000,
    pool: 10,
    fileName: null,
  };

  const createKnexConnection = sfcalls.__get__('createKnexConnection');
  const connection = createKnexConnection(settings);

  // Verify the connection was created with correct config
  expect(connection.client).toBe('mysql');
  expect(connection.connection).toEqual({
    host: 'localhost',
    user: 'testUser',
    password: 'testPass',
    database: 'testDB',
    port: 3306,
    filename: null,
  });
});

// Add after the previous test
test('Test createKnexConnection with SQLite', () => {
  const settings = {
    type: 'sqlite3',
    fileName: '/path/to/test.db',
    timeout: 1000,
    pool: 10,
  };

  const createKnexConnection = sfcalls.__get__('createKnexConnection');
  const connection = createKnexConnection(settings);

  // Verify the connection was created with correct config
  expect(connection.client).toBe('sqlite3');
  expect(connection.connection).toEqual({
    host: undefined,
    user: undefined,
    password: undefined,
    database: undefined,
    port: undefined,
    filename: '/path/to/test.db',
  });
});

test('Test sniffOrgType with NPSP objects', () => {
  const sObjectList = [
    { name: 'Account' },
    { name: 'Contact' },
    { name: 'npe01__Contacts_And_Orgs_Settings__c' },
    { name: 'GiftCommitment' },
    { name: 'CustomObject__c' },
  ];

  const sniffOrgType = sfcalls.__get__('sniffOrgType');
  const features = sniffOrgType(sObjectList);

  // Should detect NPSP from namespace and GiftCommitment object
  expect(features).toContain('npsp');
  expect(features).toContain('fundraising');
  expect(features).toContain('industryCloudBase');
  expect(features).toHaveLength(3); // Should have no duplicates
});

test('Test sniffOrgType with EDA objects', () => {
  const sObjectList = [
    { name: 'Account' },
    { name: 'Contact' },
    { name: 'hed__Course__c' },
    { name: 'CustomObject__c' },
  ];

  const sniffOrgType = sfcalls.__get__('sniffOrgType');
  const features = sniffOrgType(sObjectList);

  // Should detect EDA from namespace
  expect(features).toContain('eda');
  expect(features).toHaveLength(1);
});

test('Test sniffOrgType with multiple Industry Cloud objects', () => {
  const sObjectList = [
    { name: 'Account' },
    { name: 'Contact' },
    { name: 'CarePlan' },
    { name: 'ProgramEnrollment' },
    { name: 'Outcome' },
  ];

  const sniffOrgType = sfcalls.__get__('sniffOrgType');
  const features = sniffOrgType(sObjectList);

  // Should detect all Industry Cloud features without duplicates
  expect(features).toContain('caseManagement');
  expect(features).toContain('programManagement');
  expect(features).toContain('outcomeManagement');
  expect(features).toContain('industryCloudBase');
  expect(features).toHaveLength(4); // industryCloudBase should only appear once
});

test('Test recommendObjects with NPSP and Industry Cloud', () => {
  const sObjectList = [
    { name: 'Account' },
    { name: 'Contact' },
    { name: 'npe01__Contacts_And_Orgs_Settings__c' },
    { name: 'GiftCommitment' },
    { name: 'CustomObject__c' },
    { name: 'Another_Custom_Object__c' },
  ];

  const recommendObjects = sfcalls.__get__('recommendObjects');
  const recommended = recommendObjects(sObjectList);

  // Should include standard objects from NPSP and fundraising
  expect(recommended).toContain('Account');
  expect(recommended).toContain('Contact');
  expect(recommended).toContain('Opportunity');

  // Should include custom objects
  expect(recommended).toContain('CustomObject__c');
  expect(recommended).toContain('Another_Custom_Object__c');

  // Should not have duplicates even though Account appears in multiple feature sets
  expect(recommended.filter((obj) => obj === 'Account')).toHaveLength(1);
});

test('Test sniffOrgType detects Sales org by default', () => {
  const sObjectList = [
    { name: 'Account' },
    { name: 'Contact' },
    { name: 'Opportunity' },
    { name: 'Lead' },
    { name: 'CustomObject__c' },
  ];

  const sniffOrgType = sfcalls.__get__('sniffOrgType');
  const features = sniffOrgType(sObjectList);

  // Should detect sales when no special features found
  expect(features).toContain('sales');
  expect(features).toHaveLength(1);
});

test('Test sniffOrgType with Education Cloud objects', () => {
  const sObjectList = [
    { name: 'Account' },
    { name: 'Contact' },
    { name: 'AcademicTerm' },
    { name: 'CourseOffering' },
    { name: 'LearningProgram' },
    { name: 'CustomObject__c' },
  ];

  const sniffOrgType = sfcalls.__get__('sniffOrgType');
  const features = sniffOrgType(sObjectList);

  // Should detect Education Cloud from indicator objects
  expect(features).toContain('educationCloud');
  expect(features).toContain('industryCloudBase');
  expect(features).toHaveLength(2);
});

test('Test recommendObjects with Education Cloud', () => {
  const sObjectList = [
    { name: 'Account' },
    { name: 'Contact' },
    { name: 'AcademicTerm' },
    { name: 'CourseOffering' },
    { name: 'LearningProgram' },
    { name: 'CustomObject__c' },
    { name: 'Another_Custom_Object__c' },
  ];

  const recommendObjects = sfcalls.__get__('recommendObjects');
  const recommended = recommendObjects(sObjectList);

  // Should include standard Education Cloud objects
  expect(recommended).toContain('AcademicTerm');
  expect(recommended).toContain('CourseOffering');
  expect(recommended).toContain('LearningProgram');

  // Should include base objects
  expect(recommended).toContain('Account');
  expect(recommended).toContain('Contact');

  // Should include custom objects
  expect(recommended).toContain('CustomObject__c');
  expect(recommended).toContain('Another_Custom_Object__c');

  // Should not have duplicates even though Account appears in multiple feature sets
  expect(recommended.filter((obj) => obj === 'Account')).toHaveLength(1);
});

test('Test setWindow function', () => {
  const setwindow = sfcalls.__get__('setwindow');

  setwindow(electron.mainWindow);
  const resultWindow = sfcalls.__get__('mainWindow');

  expect(resultWindow).toBe(electron.mainWindow);
  expect(resultWindow.webContents.send).toBeDefined();
  expect(resultWindow).toHaveProperty('webContents.send');
});

test('Test setPreferences function', () => {
  const setPreferences = sfcalls.__get__('setPreferences');
  const mockPreferences = {
    defaults: {
      suppressReadOnly: true,
      suppressAudit: false,
      textEmptyString: true,
      checkboxDefault: false,
      attemptSFValues: true,
    },
    indexes: {
      lookups: true,
      picklists: false,
      externalIds: true,
    },
    picklists: {
      type: 'enum',
      unrestricted: false,
      ensureBlanks: true,
    },
    lookups: {
      type: 'char(18)',
    },
  };

  setPreferences(mockPreferences);
  const preferences = sfcalls.__get__('preferences');

  expect(preferences).toEqual(mockPreferences);
  expect(preferences.defaults.suppressReadOnly).toBe(true);
  expect(preferences.indexes.lookups).toBe(true);
  expect(preferences.picklists.type).toBe('enum');
});

test('Test logMessage function', () => {
  const logMessage = sfcalls.__get__('logMessage');

  // Set the window first
  const setwindow = sfcalls.__get__('setwindow');
  setwindow(electron.mainWindow);

  // Test sending a log message
  const result = logMessage('Test Title', 'Info', 'Test Message');

  // Verify the window's send method was called with correct parameters
  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'log_message',
    {
      sender: 'Test Title',
      channel: 'Info',
      message: 'Test Message',
    },
  );

  // Verify function returns true
  expect(result).toBe(true);

  // Verify the send method was called exactly once
  expect(electron.mainWindow.webContents.send).toHaveBeenCalledTimes(1);
});

test('Test updateLoader function', () => {
  const updateLoader = sfcalls.__get__('updateLoader');

  // Set the window first
  const setwindow = sfcalls.__get__('setwindow');
  setwindow(electron.mainWindow);

  // Test updating the loader
  updateLoader('Test Loading Message');

  // Verify the window's send method was called with correct parameters
  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'update_loader',
    {
      message: 'Test Loading Message',
    },
  );
});

// ==========================================
// loadSchemaFromFile tests
// ==========================================

test('Test loadSchemaFromFile calls showOpenDialog with correct options', async () => {
  jest.clearAllMocks();
  const loadSchemaFromFile = sfcalls.__get__('loadSchemaFromFile');
  sfcalls.setwindow(electron.mainWindow);

  jest.spyOn(fs, 'readFile').mockImplementationOnce((_path, callback) => {
    callback(null, Buffer.from(JSON.stringify({})));
  });

  loadSchemaFromFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.dialog.showOpenDialog).toHaveBeenCalledWith(
    electron.mainWindow,
    expect.objectContaining({
      title: 'Load Schema',
      filters: [{ name: 'JSON', extensions: ['json'] }],
      properties: ['openFile'],
    }),
  );
});

test('Test loadSchemaFromFile success path populates proposedSchema and sends response_schema', async () => {
  jest.clearAllMocks();
  const loadSchemaFromFile = sfcalls.__get__('loadSchemaFromFile');
  sfcalls.setwindow(electron.mainWindow);

  const schemaData = { Account: { Id: { name: 'Id', type: 'id', size: 18 } } };
  jest.spyOn(fs, 'readFile').mockImplementationOnce((_path, callback) => {
    callback(null, Buffer.from(JSON.stringify(schemaData)));
  });

  loadSchemaFromFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(sfcalls.__get__('proposedSchema')).toEqual(schemaData);

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_schema',
    expect.objectContaining({
      status: false,
      response: expect.objectContaining({ schema: schemaData }),
    }),
  );

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'log_message',
    expect.objectContaining({ sender: 'File', channel: 'Info' }),
  );
});

test('Test loadSchemaFromFile logs error when fs.readFile fails', async () => {
  jest.clearAllMocks();
  const loadSchemaFromFile = sfcalls.__get__('loadSchemaFromFile');
  sfcalls.setwindow(electron.mainWindow);

  jest.spyOn(fs, 'readFile').mockImplementationOnce((_path, callback) => {
    callback(new Error('ENOENT: file not found'), null);
  });

  loadSchemaFromFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'log_message',
    expect.objectContaining({
      sender: 'File',
      channel: 'Error',
      message: expect.stringContaining('Unable to load'),
    }),
  );
});

test('Test loadSchemaFromFile does nothing when dialog is canceled', async () => {
  jest.clearAllMocks();
  const loadSchemaFromFile = sfcalls.__get__('loadSchemaFromFile');
  sfcalls.setwindow(electron.mainWindow);

  electron.dialog.showOpenDialog.mockResolvedValueOnce(electron.mockDialogOpenCanceled);
  const readFileSpy = jest.spyOn(fs, 'readFile');

  loadSchemaFromFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(readFileSpy).not.toHaveBeenCalled();
  expect(electron.mainWindow.webContents.send).not.toHaveBeenCalled();
});

test('Test loadSchemaFromFile logs error when file contains invalid JSON', async () => {
  jest.clearAllMocks();
  const loadSchemaFromFile = sfcalls.__get__('loadSchemaFromFile');
  sfcalls.setwindow(electron.mainWindow);

  jest.spyOn(fs, 'readFile').mockImplementationOnce((_path, callback) => {
    callback(null, Buffer.from('{ not valid json '));
  });

  loadSchemaFromFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'log_message',
    expect.objectContaining({
      sender: 'File',
      channel: 'Error',
      message: expect.stringContaining('Unable to parse'),
    }),
  );

  // response_schema must NOT be sent when parsing fails.
  const { calls } = electron.mainWindow.webContents.send.mock;
  const responseSchemaCalls = calls.filter((c) => c[0] === 'response_schema');
  expect(responseSchemaCalls).toHaveLength(0);
});

test('Test loadSchemaFromFile rejects an invalid schema and keeps the current one', async () => {
  jest.clearAllMocks();
  const loadSchemaFromFile = sfcalls.__get__('loadSchemaFromFile');
  sfcalls.setwindow(electron.mainWindow);

  const currentSchema = { Account: { Id: { name: 'Id', type: 'id', size: 18 } } };
  sfcalls.__set__('proposedSchema', currentSchema);

  const badSchema = {
    Survey: {
      Answer: { name: 'Answer', type: 'picklist', size: 255 },
    },
  };
  jest.spyOn(fs, 'readFile').mockImplementationOnce((_path, callback) => {
    callback(null, Buffer.from(JSON.stringify(badSchema)));
  });

  loadSchemaFromFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(sfcalls.__get__('proposedSchema')).toBe(currentSchema);
  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'log_message',
    expect.objectContaining({
      sender: 'File',
      channel: 'Error',
      message: expect.stringContaining('Survey.Answer: picklist fields must have values.'),
    }),
  );

  const { calls } = electron.mainWindow.webContents.send.mock;
  expect(calls.filter((c) => c[0] === 'response_schema')).toHaveLength(0);
});

test('Test loadSchemaFromFile reports only the first few schema errors', async () => {
  jest.clearAllMocks();
  const loadSchemaFromFile = sfcalls.__get__('loadSchemaFromFile');
  sfcalls.setwindow(electron.mainWindow);

  // Seven tables that are not objects: five errors shown, two summarized.
  const badSchema = {
    T1: 1, T2: 2, T3: 3, T4: 4, T5: 5, T6: 6, T7: 7,
  };
  jest.spyOn(fs, 'readFile').mockImplementationOnce((_path, callback) => {
    callback(null, Buffer.from(JSON.stringify(badSchema)));
  });

  loadSchemaFromFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  const errorCalls = electron.mainWindow.webContents.send.mock.calls
    .filter((c) => c[0] === 'log_message' && c[1].channel === 'Error');
  expect(errorCalls).toHaveLength(1);
  const { message } = errorCalls[0][1];
  expect(message).toContain('T5: table must be an object of fields.');
  expect(message).not.toContain('T6');
  expect(message).toContain('...and 2 more.');
});

test('Test loadSchemaFromFile logs error when the open dialog fails', async () => {
  jest.clearAllMocks();
  const loadSchemaFromFile = sfcalls.__get__('loadSchemaFromFile');
  sfcalls.setwindow(electron.mainWindow);

  electron.dialog.showOpenDialog.mockRejectedValueOnce(new Error('dialog failed'));

  loadSchemaFromFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'log_message',
    expect.objectContaining({
      sender: 'File',
      channel: 'Error',
      message: 'Unable to open schema file: dialog failed',
    }),
  );
});

// ==========================================
// validateSchema tests
// ==========================================

// A schema that uses every property validateSchema checks.
const makeValidSchema = () => ({
  Opportunity: {
    Id: {
      name: 'Id', label: 'Opportunity ID', type: 'id', size: 18, defaultValue: null, externalId: false,
    },
    AccountId: {
      name: 'AccountId', label: 'Account ID', type: 'reference', size: 18, defaultValue: null, externalId: false, target: ['Account'],
    },
    StageName: {
      name: 'StageName', label: 'Stage', type: 'picklist', size: 255, defaultValue: 'Prospecting', externalId: false, values: ["Don't know", ''], isRestricted: true,
    },
    Amount: {
      name: 'Amount', label: 'Amount', type: 'currency', size: 0, precision: 18, scale: 2, defaultValue: 0, externalId: false,
    },
    IsPrivate: {
      name: 'IsPrivate', label: 'Private', type: 'boolean', size: 0, defaultValue: false, externalId: false,
    },
    Description: {
      name: 'Description', label: 'Description', type: 'text', size: 32000, defaultValue: null, externalId: false,
    },
  },
});

test('Test validateSchema accepts a valid schema', () => {
  const validateSchema = sfcalls.__get__('validateSchema');
  expect(validateSchema(makeValidSchema())).toEqual({ valid: true, errors: [] });
  expect(validateSchema({})).toEqual({ valid: true, errors: [] });
});

test('Test validateSchema accepts a schema built from Salesforce describes', () => {
  const validateSchema = sfcalls.__get__('validateSchema');
  const buildFields = sfcalls.__get__('buildFields');
  const describes = JSON.parse(fs.readFileSync('src/tests/sampleSObjectDescribes.json'));
  sfcalls.setPreferences(samplePrefs);

  const schema = {
    Account: buildFields(describes.Account.fields),
    Contact: buildFields(describes.Contact.fields),
  };
  // Round trip through JSON, as saving and loading the schema does.
  expect(validateSchema(JSON.parse(JSON.stringify(schema)))).toEqual({ valid: true, errors: [] });
});

test.each([
  ['the top level is an array', () => [], 'Schema must be an object of tables.'],
  ['the top level is null', () => null, 'Schema must be an object of tables.'],
  ['the top level is a string', () => 'schema', 'Schema must be an object of tables.'],
  ['a table name is empty', (s) => ({ ...s, '': {} }), 'Table names must not be empty.'],
  ['a table is not an object', (s) => ({ ...s, Bad: [] }), 'Bad: table must be an object of fields.'],
  ['a field is not an object', (s) => { s.Opportunity.Bad = 'text'; return s; }, 'Opportunity.Bad: field must be an object.'],
  ['a field name is missing', (s) => { delete s.Opportunity.Amount.name; return s; }, 'Opportunity.Amount: name must be a string matching its key.'],
  ['a field name does not match its key', (s) => { s.Opportunity.Amount.name = 'Other'; return s; }, 'Opportunity.Amount: name must be a string matching its key.'],
  ['a field type is unknown', (s) => { s.Opportunity.Amount.type = 'enum'; return s; }, 'Opportunity.Amount: type "enum" is not a known field type.'],
  ['a field type is missing', (s) => { delete s.Opportunity.Amount.type; return s; }, 'Opportunity.Amount: type undefined is not a known field type.'],
  ['a field type is an inherited property', (s) => { s.Opportunity.Amount.type = 'constructor'; return s; }, 'Opportunity.Amount: type "constructor" is not a known field type.'],
  ['size is not an integer', (s) => { s.Opportunity.Amount.size = 1.5; return s; }, 'Opportunity.Amount: size must be an integer from 0 to 2147483647.'],
  ['size is a string', (s) => { s.Opportunity.Amount.size = '18) ; DROP TABLE t; --'; return s; }, 'Opportunity.Amount: size must be an integer from 0 to 2147483647.'],
  ['size is negative', (s) => { s.Opportunity.Amount.size = -1; return s; }, 'Opportunity.Amount: size must be an integer from 0 to 2147483647.'],
  ['size is too large', (s) => { s.Opportunity.Amount.size = 2147483648; return s; }, 'Opportunity.Amount: size must be an integer from 0 to 2147483647.'],
  ['precision is too large', (s) => { s.Opportunity.Amount.precision = 66; return s; }, 'Opportunity.Amount: precision must be an integer from 0 to 65.'],
  ['precision is null', (s) => { s.Opportunity.Amount.precision = null; return s; }, 'Opportunity.Amount: precision must be an integer from 0 to 65.'],
  ['scale is too large', (s) => { s.Opportunity.Amount.scale = 31; return s; }, 'Opportunity.Amount: scale must be an integer from 0 to 30.'],
  ['scale is negative', (s) => { s.Opportunity.Amount.scale = -2; return s; }, 'Opportunity.Amount: scale must be an integer from 0 to 30.'],
  ['values is not an array', (s) => { s.Opportunity.StageName.values = 'Open'; return s; }, 'Opportunity.StageName: values must be an array of strings.'],
  ['values contains a non-string', (s) => { s.Opportunity.StageName.values = ['Open', 1]; return s; }, 'Opportunity.StageName: values must be an array of strings.'],
  ['a picklist has no values', (s) => { delete s.Opportunity.StageName.values; return s; }, 'Opportunity.StageName: picklist fields must have values.'],
  ['defaultValue is an object', (s) => { s.Opportunity.Amount.defaultValue = {}; return s; }, 'Opportunity.Amount: defaultValue must be a string, number, boolean, or null.'],
  ['defaultValue is an array', (s) => { s.Opportunity.Amount.defaultValue = [0]; return s; }, 'Opportunity.Amount: defaultValue must be a string, number, boolean, or null.'],
  ['externalId is not a boolean', (s) => { s.Opportunity.Amount.externalId = 'true'; return s; }, 'Opportunity.Amount: externalId must be a boolean.'],
  ['isRestricted is not a boolean', (s) => { s.Opportunity.StageName.isRestricted = 1; return s; }, 'Opportunity.StageName: isRestricted must be a boolean.'],
  ['label is not a string', (s) => { s.Opportunity.Amount.label = 5; return s; }, 'Opportunity.Amount: label must be a string.'],
  ['target is not an array', (s) => { s.Opportunity.AccountId.target = 'Account'; return s; }, 'Opportunity.AccountId: target must be an array of strings.'],
  ['target contains a non-string', (s) => { s.Opportunity.AccountId.target = ['Account', null]; return s; }, 'Opportunity.AccountId: target must be an array of strings.'],
])('Test validateSchema rejects a schema when %s', (_description, mutate, expectedError) => {
  const validateSchema = sfcalls.__get__('validateSchema');
  const result = validateSchema(mutate(makeValidSchema()));
  expect(result.valid).toBe(false);
  expect(result.errors).toEqual([expectedError]);
});

test('Test validateSchema reports every error it finds', () => {
  const validateSchema = sfcalls.__get__('validateSchema');
  const schema = makeValidSchema();
  schema.Opportunity.Amount.size = -1;
  schema.Opportunity.Amount.externalId = 'yes';
  schema.Account = 'not a table';

  const result = validateSchema(schema);
  expect(result.valid).toBe(false);
  expect(result.errors).toEqual([
    'Opportunity.Amount: size must be an integer from 0 to 2147483647.',
    'Opportunity.Amount: externalId must be a boolean.',
    'Account: table must be an object of fields.',
  ]);
});

// DEPRECATED(password-login): remove or convert to OAuth when #290 is done.
test('Test sf_login success path', async () => {
  jest.clearAllMocks();
  sfcalls.setwindow(electron.mainWindow);

  const mockEvent = { sender: { getTitle: jest.fn().mockReturnValue('Test Window') } };
  const mockArgs = {
    mode: 'password',
    url: 'https://test.salesforce.com',
    username: 'test@test.com',
    password: 'testpassword',
    token: 'testtoken',
  };

  sfcalls.handlers.sf_login(mockEvent, mockArgs);
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_login',
    expect.objectContaining({
      status: true,
      message: 'Login Successful',
    }),
  );
  expect(sfcalls.__get__('activeConnection')).not.toBeNull();
});

// DEPRECATED(password-login): remove or convert to OAuth when #290 is done.
test('Test sf_login auth failure path', async () => {
  jest.clearAllMocks();
  jsforce.Connection.mockImplementationOnce(() => ({
    on: jest.fn(),
    login: jest.fn().mockRejectedValue(new Error('INVALID_LOGIN: Invalid username, password, security token')),
    limitInfo: {},
  }));
  sfcalls.setwindow(electron.mainWindow);

  const mockEvent = { sender: { getTitle: jest.fn().mockReturnValue('Test Window') } };
  const mockArgs = {
    mode: 'password',
    url: 'https://test.salesforce.com',
    username: 'wrong@test.com',
    password: 'wrongpassword',
    token: '',
  };

  sfcalls.handlers.sf_login(mockEvent, mockArgs);
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_login',
    expect.objectContaining({
      status: false,
      message: 'Login Failed',
    }),
  );
});

test('Test sf_login oauth failure path returns renderer error instead of unhandled rejection', async () => {
  jest.clearAllMocks();
  const mockAttemptLogin = jest.spyOn(oauth, 'attemptLogin')
    .mockRejectedValue(new Error('Missing OAuth credentials. Both Client ID and Client Secret are required.'));
  sfcalls.setwindow(electron.mainWindow);

  const mockEvent = { sender: { getTitle: jest.fn().mockReturnValue('Test Window') } };
  const mockArgs = {
    mode: 'oauth',
    url: 'https://login.salesforce.com',
  };

  sfcalls.handlers.sf_login(mockEvent, mockArgs);
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(mockAttemptLogin).toHaveBeenCalledWith('https://login.salesforce.com');
  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_login',
    expect.objectContaining({
      status: false,
      message: 'Login Failed',
    }),
  );
});

// DEPRECATED(password-login): remove this test when #290 is done.
test('Test sf_login password path trims the token but not the password', async () => {
  jest.clearAllMocks();
  const mockLogin = jest.fn().mockResolvedValue({ organizationId: 'testOrgId', id: 'testUserId' });
  jsforce.Connection.mockImplementationOnce(() => ({
    on: jest.fn(),
    login: mockLogin,
    limitInfo: {},
  }));
  sfcalls.setwindow(electron.mainWindow);

  const mockEvent = { sender: { getTitle: jest.fn().mockReturnValue('Test Window') } };
  sfcalls.handlers.sf_login(mockEvent, {
    mode: 'password',
    url: 'https://test.salesforce.com',
    username: 'test@test.com',
    password: ' pass word ',
    token: '  tok123 ',
  });
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(mockLogin).toHaveBeenCalledWith('test@test.com', ' pass word tok123');
});

// DEPRECATED(password-login): remove this test when #290 is done.
test('Test sf_login password path logs a deprecation warning', async () => {
  jest.clearAllMocks();
  sfcalls.setwindow(electron.mainWindow);

  const mockEvent = { sender: { getTitle: jest.fn().mockReturnValue('Test Window') } };
  sfcalls.handlers.sf_login(mockEvent, {
    mode: 'password',
    url: 'https://test.salesforce.com',
    username: 'test@test.com',
    password: 'testpassword',
    token: '',
  });
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'log_message',
    expect.objectContaining({
      channel: 'Warn',
      message: expect.stringContaining('deprecated'),
    }),
  );
});

test('Test sf_login oauth success stores refreshable connection and username', async () => {
  jest.clearAllMocks();
  const oauth2Config = {
    loginUrl: 'https://login.salesforce.com',
    clientId: 'cid',
    clientSecret: 'secret',
    redirectUri: 'http://localhost:3835/callback',
  };
  const mockAttemptLogin = jest.spyOn(oauth, 'attemptLogin').mockResolvedValue({
    conn: {
      instanceUrl: 'https://na1.salesforce.com',
      accessToken: 'access',
      refreshToken: 'refresh',
      limitInfo: {},
    },
    userInfo: { id: '005xx', organizationId: '00Dxx', username: 'oauth.user@example.com' },
    oauth2Config,
  });
  sfcalls.setwindow(electron.mainWindow);

  const mockEvent = { sender: { getTitle: jest.fn().mockReturnValue('Test Window') } };
  sfcalls.handlers.sf_login(mockEvent, { mode: 'oauth', url: 'https://login.salesforce.com' });
  await new Promise((resolve) => { process.nextTick(resolve); });

  const stored = sfcalls.__get__('activeConnection');
  expect(stored.mode).toBe('oauth');
  expect(stored.refreshToken).toBe('refresh');
  expect(stored.oauth2Config).toEqual(oauth2Config);
  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_login',
    expect.objectContaining({
      status: true,
      response: expect.objectContaining({ username: 'oauth.user@example.com' }),
    }),
  );

  // Rebuilt connections carry the OAuth client config so jsforce can refresh.
  jsforce.Connection.mockClear();
  sfcalls.__get__('getActiveSalesforceConnection')();
  expect(jsforce.Connection).toHaveBeenCalledWith(expect.objectContaining({
    loginUrl: 'https://login.salesforce.com',
    oauth2: oauth2Config,
    refreshToken: 'refresh',
  }));
  mockAttemptLogin.mockRestore();
});

test('Test getActiveSalesforceConnection omits refresh token without OAuth config', () => {
  jest.clearAllMocks();
  sfcalls.__set__('activeConnection', {
    mode: 'password',
    loginUrl: 'https://test.salesforce.com',
    instanceUrl: 'https://na1.salesforce.com',
    accessToken: 'session',
    refreshToken: 'should-not-be-used',
    version: '63.0',
  });

  sfcalls.__get__('getActiveSalesforceConnection')();

  const connConfig = jsforce.Connection.mock.calls[0][0];
  expect(connConfig.refreshToken).toBeUndefined();
  expect(connConfig.oauth2).toBeUndefined();
});

test('Test getActiveSalesforceConnection keeps refreshed access token', () => {
  jest.clearAllMocks();
  const mockOn = jest.fn();
  jsforce.Connection.mockImplementationOnce(() => ({ on: mockOn }));
  sfcalls.__set__('activeConnection', {
    mode: 'oauth',
    instanceUrl: 'https://na1.salesforce.com',
    accessToken: 'old-token',
    refreshToken: 'refresh',
    oauth2Config: { clientId: 'cid' },
    version: '63.0',
  });

  sfcalls.__get__('getActiveSalesforceConnection')();
  const refreshHandler = mockOn.mock.calls.find((c) => c[0] === 'refresh')[1];
  refreshHandler('new-token');

  expect(sfcalls.__get__('activeConnection').accessToken).toBe('new-token');
});

test('Test sf_logout revokes the refresh token for OAuth sessions', async () => {
  jest.clearAllMocks();
  const mockLogout = jest.fn().mockResolvedValue({});
  jsforce.Connection.mockImplementationOnce(() => ({
    on: jest.fn(),
    logout: mockLogout,
    limitInfo: {},
  }));
  sfcalls.__set__('activeConnection', {
    mode: 'oauth',
    instanceUrl: 'https://na1.salesforce.com',
    accessToken: 'access',
    refreshToken: 'refresh',
    oauth2Config: { clientId: 'cid' },
    version: '63.0',
  });
  sfcalls.setwindow(electron.mainWindow);

  sfcalls.handlers.sf_logout({ sender: { getTitle: jest.fn() } }, {});
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(mockLogout).toHaveBeenCalledWith(true);
  expect(sfcalls.__get__('activeConnection')).toBeNull();
});

test('Test sf_logout success path', async () => {
  jest.clearAllMocks();
  sfcalls.__set__('activeConnection', {
    instanceUrl: 'https://test.salesforce.com',
    accessToken: 'testToken',
    version: '63.0',
  });
  sfcalls.setwindow(electron.mainWindow);

  const mockEvent = { sender: { getTitle: jest.fn().mockReturnValue('Test Window') } };
  const mockArgs = {};

  sfcalls.handlers.sf_logout(mockEvent, mockArgs);
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_logout',
    expect.objectContaining({
      status: true,
      message: 'Logout Successful',
    }),
  );
  expect(sfcalls.__get__('activeConnection')).toBeNull();
});

test('Test sf_logout error path', async () => {
  jest.clearAllMocks();
  jsforce.Connection.mockImplementationOnce(() => ({
    on: jest.fn(),
    logout: { then: (_onFulfilled, onRejected) => onRejected(new Error('Logout requested for unknown user')) },
    limitInfo: {},
  }));
  sfcalls.__set__('activeConnection', {
    instanceUrl: 'https://test.salesforce.com',
    accessToken: 'testToken',
    version: '63.0',
  });
  sfcalls.setwindow(electron.mainWindow);

  const mockEvent = { sender: { getTitle: jest.fn().mockReturnValue('Test Window') } };
  const mockArgs = {};

  sfcalls.handlers.sf_logout(mockEvent, mockArgs);
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_logout',
    expect.objectContaining({
      status: false,
      message: 'Logout Failed',
    }),
  );
});

test('Test sf_describeGlobal success path', async () => {
  jest.clearAllMocks();
  sfcalls.__set__('activeConnection', {
    instanceUrl: 'https://test.salesforce.com',
    accessToken: 'testToken',
    version: '63.0',
  });
  sfcalls.setwindow(electron.mainWindow);
  sfcalls.setPreferences(samplePrefs);

  const mockEvent = { sender: electron.mainWindow.webContents };
  const mockArgs = {};

  sfcalls.handlers.sf_describeGlobal(mockEvent, mockArgs);
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_list_objects',
    expect.objectContaining({
      status: true,
      message: 'Describe Global Successful',
      response: expect.objectContaining({
        sobjects: [],
        recommended: expect.any(Array),
      }),
    }),
  );
});

test('Test sf_describeGlobal error path', async () => {
  jest.clearAllMocks();
  jsforce.Connection.mockImplementationOnce(() => ({
    on: jest.fn(),
    describeGlobal: jest.fn().mockRejectedValue(new Error('Connection timed out')),
    limitInfo: {},
  }));
  sfcalls.__set__('activeConnection', {
    instanceUrl: 'https://test.salesforce.com',
    accessToken: 'testToken',
    version: '63.0',
  });
  sfcalls.setwindow(electron.mainWindow);

  const mockEvent = { sender: electron.mainWindow.webContents };
  const mockArgs = {};

  sfcalls.handlers.sf_describeGlobal(mockEvent, mockArgs);
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_error',
    expect.objectContaining({
      status: false,
      message: 'Describe Global Failed',
    }),
  );
});

test('Test sf_getObjectFields success path', async () => {
  jest.clearAllMocks();
  const mockFields = [
    {
      name: 'Id',
      type: 'id',
      length: 18,
      label: 'Account ID',
      calculated: false,
      updateable: false,
      createable: false,
      defaultValue: null,
      externalId: false,
      picklistValues: [],
    },
    {
      name: 'Name',
      type: 'string',
      length: 80,
      label: 'Account Name',
      calculated: false,
      updateable: true,
      createable: true,
      defaultValue: null,
      externalId: false,
      picklistValues: [],
    },
  ];

  jsforce.Connection.mockImplementationOnce(() => ({
    on: jest.fn(),
    sobject: jest.fn().mockReturnValue({
      describe: jest.fn().mockResolvedValue({ name: 'Account', fields: mockFields }),
    }),
    limitInfo: {},
  }));
  sfcalls.__set__('activeConnection', {
    instanceUrl: 'https://test.salesforce.com',
    accessToken: 'testToken',
    version: '63.0',
  });
  sfcalls.setwindow(electron.mainWindow);
  sfcalls.setPreferences(samplePrefs);

  const mockEvent = { sender: electron.mainWindow.webContents };
  const mockArgs = { objects: ['Account'] };

  sfcalls.handlers.sf_getObjectFields(mockEvent, mockArgs);
  await new Promise((resolve) => { process.nextTick(resolve); });

  // proposedSchema should have been populated with the Account fields.
  const schema = sfcalls.__get__('proposedSchema');
  expect(schema).toHaveProperty('Account');
  expect(schema.Account).toHaveProperty('Id');
  expect(schema.Account).toHaveProperty('Name');

  // response_schema should have been sent to the renderer.
  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_schema',
    expect.objectContaining({
      status: false,
      message: 'Processed Objects',
      response: expect.objectContaining({
        schema: expect.objectContaining({ Account: expect.any(Object) }),
      }),
    }),
  );
});

test('Test sf_getObjectFields error path', async () => {
  jest.clearAllMocks();
  jsforce.Connection.mockImplementationOnce(() => ({
    on: jest.fn(),
    sobject: jest.fn().mockReturnValue({
      describe: jest.fn().mockRejectedValue(new Error('Object not found')),
    }),
    limitInfo: {},
  }));
  sfcalls.__set__('activeConnection', {
    instanceUrl: 'https://test.salesforce.com',
    accessToken: 'testToken',
    version: '63.0',
  });
  sfcalls.setwindow(electron.mainWindow);
  sfcalls.setPreferences(samplePrefs);

  const mockEvent = { sender: electron.mainWindow.webContents };
  const mockArgs = { objects: ['NonExistentObject__c'] };

  sfcalls.handlers.sf_getObjectFields(mockEvent, mockArgs);
  await new Promise((resolve) => { process.nextTick(resolve); });

  // An error log message should have been sent for the failed describe.
  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'log_message',
    expect.objectContaining({
      channel: 'Error',
      message: expect.stringContaining('NonExistentObject__c'),
    }),
  );
});

// ==========================================
// validateConnection tests
// ==========================================

test('Test validateConnection success path', async () => {
  const validateConnection = sfcalls.__get__('validateConnection');
  const mockKnexDb = {
    raw: jest.fn().mockResolvedValue([{ isUp: 1 }]),
  };

  await expect(validateConnection(mockKnexDb)).resolves.toEqual([{ isUp: 1 }]);
  expect(mockKnexDb.raw).toHaveBeenCalledWith('SELECT 1 AS isUp');
});

test('Test validateConnection DB error path', async () => {
  const validateConnection = sfcalls.__get__('validateConnection');
  const mockKnexDb = {
    raw: jest.fn().mockRejectedValue(new Error('connection refused')),
  };

  await expect(validateConnection(mockKnexDb)).rejects.toThrow('connection refused');
  expect(mockKnexDb.raw).toHaveBeenCalledWith('SELECT 1 AS isUp');
});

// ==========================================
// buildTable tests
// ==========================================

// Preferences for buildTable unit tests — all indexes and SF-defaults disabled.
const buildTablePrefs = {
  theme: 'Cyborg',
  indexes: {
    externalIds: false,
    lookups: false,
    picklists: false,
  },
  picklists: {
    type: 'enum',
    unrestricted: false,
    ensureBlanks: false,
  },
  lookups: {
    type: 'char(18)',
  },
  defaults: {
    attemptSFValues: false,
    textEmptyString: false,
    suppressReadOnly: false,
    suppressAudit: false,
    checkboxDefault: false,
  },
};

// Restores typeResolverBases fields that earlier tests mutate without reverting.
// resolveFieldType mutates the shared object but has no restore path, so we fix
// it before tests that require the canonical picklist→enum and reference→reference mappings.
const resetTypeResolver = () => {
  const typeResolverBases = sfcalls.__get__('typeResolverBases');
  typeResolverBases.picklist = 'enum';
  typeResolverBases.reference = 'reference';
};

// Stands in for a knex instance on a dialect that restricts values with checkIn().
const pgDbStub = { client: { dialect: 'postgresql' } };

// Creates a minimal knex column stub with the methods buildTable may call.
const makeColumnMock = () => ({
  checkIn: jest.fn().mockReturnThis(),
  collate: jest.fn().mockReturnThis(),
  defaultTo: jest.fn().mockReturnThis(),
  index: jest.fn().mockReturnThis(),
});

// Creates a full knex table stub whose column methods each return a fresh column mock.
const makeTableMock = (tableName) => ({
  _tableName: tableName,
  binary: jest.fn().mockReturnValue(makeColumnMock()),
  boolean: jest.fn().mockReturnValue(makeColumnMock()),
  biginteger: jest.fn().mockReturnValue(makeColumnMock()),
  date: jest.fn().mockReturnValue(makeColumnMock()),
  datetime: jest.fn().mockReturnValue(makeColumnMock()),
  decimal: jest.fn().mockReturnValue(makeColumnMock()),
  float: jest.fn().mockReturnValue(makeColumnMock()),
  integer: jest.fn().mockReturnValue(makeColumnMock()),
  specificType: jest.fn().mockReturnValue(makeColumnMock()),
  string: jest.fn().mockReturnValue(makeColumnMock()),
  text: jest.fn().mockReturnValue(makeColumnMock()),
  time: jest.fn().mockReturnValue(makeColumnMock()),
});

test('Test buildTable invokes the correct column method for each field type', () => {
  const buildTable = sfcalls.__get__('buildTable');
  resetTypeResolver();
  sfcalls.setPreferences(buildTablePrefs);
  sfcalls.__set__('proposedSchema', {
    TestObject: {
      BinaryFld: {
        name: 'BinaryFld', type: 'byte', size: 8, defaultValue: null, externalId: false,
      },
      BoolFld: {
        name: 'BoolFld', type: 'boolean', size: 0, defaultValue: null, externalId: false,
      },
      BigIntFld: {
        name: 'BigIntFld', type: 'long', size: 18, defaultValue: null, externalId: false,
      },
      DateFld: {
        name: 'DateFld', type: 'date', size: 10, defaultValue: null, externalId: false,
      },
      DatetimeFld: {
        name: 'DatetimeFld', type: 'datetime', size: 10, defaultValue: null, externalId: false,
      },
      DecimalFld: {
        name: 'DecimalFld', type: 'double', size: 18, precision: 15, scale: 2, defaultValue: null, externalId: false,
      },
      EnumFld: {
        name: 'EnumFld', type: 'picklist', size: 255, defaultValue: null, externalId: false, values: ['A', 'B'], isRestricted: true,
      },
      IntFld: {
        name: 'IntFld', type: 'int', size: 4, defaultValue: null, externalId: false,
      },
      RefFld: {
        name: 'RefFld', type: 'reference', size: 18, defaultValue: null, externalId: false,
      },
      TextFld: {
        name: 'TextFld', type: 'textarea', size: 1000, defaultValue: null, externalId: false,
      },
      TimeFld: {
        name: 'TimeFld', type: 'time', size: 10, defaultValue: null, externalId: false,
      },
      StrFld: {
        name: 'StrFld', type: 'string', size: 100, defaultValue: null, externalId: false,
      },
    },
  });

  const table = makeTableMock('TestObject');
  buildTable(table, pgDbStub);

  expect(table.binary).toHaveBeenCalledWith('BinaryFld', 8);
  expect(table.boolean).toHaveBeenCalledWith('BoolFld');
  expect(table.biginteger).toHaveBeenCalledWith('BigIntFld');
  expect(table.date).toHaveBeenCalledWith('DateFld');
  expect(table.datetime).toHaveBeenCalledWith('DatetimeFld');
  expect(table.decimal).toHaveBeenCalledWith('DecimalFld', 15, 2);
  expect(table.text).toHaveBeenCalledWith('EnumFld');
  expect(table.text.mock.results[0].value.checkIn).toHaveBeenCalledWith(['A', 'B']);
  expect(table.integer).toHaveBeenCalledWith('IntFld');
  expect(table.string).toHaveBeenCalledWith('RefFld', 18);
  expect(table.string).toHaveBeenCalledWith('StrFld', 100);
  expect(table.text).toHaveBeenCalledWith('TextFld');
  expect(table.time).toHaveBeenCalledWith('TimeFld');
});

test('Test buildTable calls collate on reference-type fields', () => {
  const buildTable = sfcalls.__get__('buildTable');
  resetTypeResolver();
  sfcalls.setPreferences(buildTablePrefs);
  const refColMock = makeColumnMock();
  sfcalls.__set__('proposedSchema', {
    Contact: {
      AccountId: {
        name: 'AccountId', type: 'reference', size: 18, defaultValue: null, externalId: false,
      },
    },
  });

  const table = makeTableMock('Contact');
  table.string = jest.fn().mockReturnValue(refColMock);

  buildTable(table);

  expect(table.string).toHaveBeenCalledWith('AccountId', 18);
  expect(refColMock.collate).toHaveBeenCalledWith('utf8mb4_bin');
});

test('Test buildTable creates index for externalId fields', () => {
  const buildTable = sfcalls.__get__('buildTable');
  sfcalls.setPreferences({
    ...buildTablePrefs,
    indexes: { externalIds: true, lookups: false, picklists: false },
  });

  const colMock = makeColumnMock();
  sfcalls.__set__('proposedSchema', {
    Account: {
      External_ID__c: {
        name: 'External_ID__c', type: 'string', size: 36, defaultValue: null, externalId: true,
      },
    },
  });

  const table = makeTableMock('Account');
  table.string = jest.fn().mockReturnValue(colMock);

  buildTable(table);

  expect(colMock.index).toHaveBeenCalledWith('Account_External_ID__c');
});

test('Test buildTable creates index for lookup (reference) fields', () => {
  const buildTable = sfcalls.__get__('buildTable');
  sfcalls.setPreferences({
    ...buildTablePrefs,
    indexes: { externalIds: false, lookups: true, picklists: false },
  });

  const colMock = makeColumnMock();
  sfcalls.__set__('proposedSchema', {
    Contact: {
      AccountId: {
        name: 'AccountId', type: 'reference', size: 18, defaultValue: null, externalId: false,
      },
    },
  });

  const table = makeTableMock('Contact');
  table.string = jest.fn().mockReturnValue(colMock);

  buildTable(table);

  expect(colMock.index).toHaveBeenCalledWith('Contact_AccountId');
});

test('Test buildTable creates index for picklist fields', () => {
  const buildTable = sfcalls.__get__('buildTable');
  sfcalls.setPreferences({
    ...buildTablePrefs,
    indexes: { externalIds: false, lookups: false, picklists: true },
  });

  const colMock = makeColumnMock();
  sfcalls.__set__('proposedSchema', {
    Opportunity: {
      StageName: {
        name: 'StageName', type: 'picklist', size: 40, defaultValue: null, externalId: false, values: ['Prospecting', 'Closed Won'], isRestricted: true,
      },
    },
  });

  const table = makeTableMock('Opportunity');
  // Override both text and string: if the type resolver has been mutated by an earlier
  // test, picklist may resolve to 'string' (default branch) instead of 'enum'. Either
  // way the field is still indexed because addIndex checks field.type, not fieldType.
  table.text = jest.fn().mockReturnValue(colMock);
  table.string = jest.fn().mockReturnValue(colMock);

  buildTable(table, pgDbStub);

  expect(colMock.index).toHaveBeenCalledWith('Opportunity_StageName');
});

test('Test buildTable does NOT create index when index preferences are disabled', () => {
  const buildTable = sfcalls.__get__('buildTable');
  sfcalls.setPreferences(buildTablePrefs);

  const colMock = makeColumnMock();
  sfcalls.__set__('proposedSchema', {
    Account: {
      ExtId: {
        name: 'ExtId', type: 'string', size: 36, defaultValue: null, externalId: true,
      },
      AccountId: {
        name: 'AccountId', type: 'reference', size: 18, defaultValue: null, externalId: false,
      },
      StageName: {
        name: 'StageName', type: 'picklist', size: 40, defaultValue: null, externalId: false, values: ['Open'], isRestricted: true,
      },
    },
  });

  const table = {
    _tableName: 'Account',
    binary: jest.fn().mockReturnValue(colMock),
    boolean: jest.fn().mockReturnValue(colMock),
    biginteger: jest.fn().mockReturnValue(colMock),
    date: jest.fn().mockReturnValue(colMock),
    datetime: jest.fn().mockReturnValue(colMock),
    decimal: jest.fn().mockReturnValue(colMock),
    float: jest.fn().mockReturnValue(colMock),
    integer: jest.fn().mockReturnValue(colMock),
    specificType: jest.fn().mockReturnValue(colMock),
    string: jest.fn().mockReturnValue(colMock),
    text: jest.fn().mockReturnValue(colMock),
    time: jest.fn().mockReturnValue(colMock),
  };

  buildTable(table, pgDbStub);

  expect(colMock.index).not.toHaveBeenCalled();
});

// ==========================================
// Picklist value escaping in generated DDL
// ==========================================

// Picklist values that break naive quoting in at least one dialect.
const hostilePicklistValues = ["Don't know", 'a\\', "x\\'", "x'); DROP TABLE t; --"];

/**
 * Splits generated SQL into its string literals and the text outside them,
 * following the quoting rules of the given dialect. Only the escapes the test
 * values need are decoded: doubled quotes, and backslash escapes where the
 * dialect treats backslash as an escape character.
 * @param {String} sql the SQL statement to scan.
 * @param {String} dialect the knex dialect name.
 * @returns {Object} the decoded literals, and the SQL outside of any literal.
 */
const scanSqlLiterals = (sql, dialect) => {
  const literals = [];
  let outside = '';
  let i = 0;
  while (i < sql.length) {
    const isPgEscapeString = dialect === 'postgresql' && sql[i] === 'E' && sql[i + 1] === "'"
      && !/\w/.test(sql[i - 1] || '');
    if (sql[i] === "'" || isPgEscapeString) {
      const backslashEscapes = dialect === 'mysql' || isPgEscapeString;
      i += isPgEscapeString ? 2 : 1;
      let value = '';
      let closed = false;
      while (!closed) {
        if (i >= sql.length) {
          throw new Error(`Unterminated literal in: ${sql}`);
        }
        if (backslashEscapes && sql[i] === '\\') {
          value += sql[i + 1];
          i += 2;
        } else if (sql[i] === "'" && sql[i + 1] === "'") {
          value += "'";
          i += 2;
        } else if (sql[i] === "'") {
          closed = true;
          i += 1;
        } else {
          value += sql[i];
          i += 1;
        }
      }
      literals.push(value);
    } else {
      outside += sql[i];
      i += 1;
    }
  }
  return { literals, outside };
};

/**
 * Generates the DDL for a single table from the proposed schema with a real knex client.
 * @param {String} client the knex client name.
 * @param {String} tableName the table in the proposed schema to build.
 * @returns {Promise<Array>} the generated SQL statements as strings.
 */
const generatePicklistDdl = async (client, tableName) => {
  const buildTable = sfcalls.__get__('buildTable');
  const db = jest.requireActual('knex')({ client, useNullAsDefault: true });
  const result = await db.schema
    .createTable(tableName, (table) => buildTable(table, db))
    .generateDdlCommands();
  // SQLite returns plain strings, the other dialects return { sql } objects.
  return {
    dialect: db.client.dialect,
    statements: result.sql.map((statement) => statement.sql || statement),
  };
};

// The literal each hostile value should produce, per dialect.
const expectedPicklistLiterals = {
  mysql2: ["'Don\\'t know'", "'a\\\\'", "'x\\\\\\''", "'x\\'); DROP TABLE t; --'"],
  pg: ["'Don''t know'", "E'a\\\\'", "E'x\\\\'''", "'x''); DROP TABLE t; --'"],
  sqlite3: ["'Don''t know'", "'a\\'", "'x\\'''", "'x''); DROP TABLE t; --'"],
};

test.each(['mysql2', 'pg', 'sqlite3'])('Test picklist values are escaped in %s DDL', async (client) => {
  resetTypeResolver();
  sfcalls.setPreferences(buildTablePrefs);
  sfcalls.__set__('proposedSchema', {
    Survey: {
      Answer: {
        name: 'Answer', type: 'picklist', size: 255, defaultValue: null, externalId: false, values: [...hostilePicklistValues], isRestricted: true,
      },
    },
  });

  const { dialect, statements } = await generatePicklistDdl(client, 'Survey');

  // One create table statement, with nothing outside the literals that ends it early.
  expect(statements).toHaveLength(1);
  const { literals, outside } = scanSqlLiterals(statements[0], dialect);
  expect(outside).not.toContain(';');
  expect(outside).not.toMatch(/drop/i);

  // Each value appears exactly once, as a literal that decodes back to the raw value.
  expect(literals).toEqual(hostilePicklistValues);
  expectedPicklistLiterals[client].forEach((literal) => {
    expect(statements[0].split(literal)).toHaveLength(2);
  });
});

test.each(['mysql2', 'pg', 'sqlite3'])('Test ensureBlanks adds an escaped blank value in %s DDL', async (client) => {
  resetTypeResolver();
  sfcalls.setPreferences({
    ...buildTablePrefs,
    picklists: { ...buildTablePrefs.picklists, ensureBlanks: true },
  });
  sfcalls.__set__('proposedSchema', {
    Survey: {
      Answer: {
        name: 'Answer', type: 'picklist', size: 255, defaultValue: null, externalId: false, values: ["Don't know"], isRestricted: true,
      },
      Empty: {
        name: 'Empty', type: 'picklist', size: 255, defaultValue: null, externalId: false, values: [], isRestricted: true,
      },
    },
  });

  const { dialect, statements } = await generatePicklistDdl(client, 'Survey');

  expect(statements).toHaveLength(1);
  expect(scanSqlLiterals(statements[0], dialect).literals).toEqual(["Don't know", '', '']);
});

test('Test picklist with no values allows only a blank value', async () => {
  resetTypeResolver();
  sfcalls.setPreferences(buildTablePrefs);
  sfcalls.__set__('proposedSchema', {
    Survey: {
      Empty: {
        name: 'Empty', type: 'picklist', size: 255, defaultValue: null, externalId: false, values: [], isRestricted: true,
      },
    },
  });

  const { statements } = await generatePicklistDdl('pg', 'Survey');

  expect(statements[0]).toContain('"Empty" text check ("Empty" in (\'\'))');
});

// ==========================================
// buildDatabase / knex_schema tests
// ==========================================

test('Test buildDatabase success path sends response_db_generated', async () => {
  jest.clearAllMocks();
  sfcalls.setwindow(electron.mainWindow);
  sfcalls.setPreferences(buildTablePrefs);
  resetTypeResolver();

  sfcalls.__set__('proposedSchema', {
    Account: {
      Id: {
        name: 'Id', type: 'id', size: 18, defaultValue: null, externalId: false,
      },
      Name: {
        name: 'Name', type: 'string', size: 255, defaultValue: null, externalId: false,
      },
    },
  });

  const mockSchema = { createTable: jest.fn().mockResolvedValue(true) };
  const mockDb = { schema: mockSchema, destroy: jest.fn().mockResolvedValue() };
  sfcalls.__set__('createKnexConnection', jest.fn().mockReturnValue(mockDb));
  sfcalls.__set__('validateConnection', jest.fn().mockResolvedValue([{ isUp: 1 }]));

  const mockEvent = { sender: electron.mainWindow.webContents };
  sfcalls.handlers.knex_schema(mockEvent, {
    type: 'mysql', host: 'localhost', username: 'u', password: 'p', dbname: 'db', port: 3306,
  });

  await new Promise((resolve) => { process.nextTick(resolve); });
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_db_generated',
    expect.objectContaining({
      status: true,
      message: 'Database created',
      responses: { Account: true },
    }),
  );
});

test('Test buildDatabase ER_TOO_BIG_ROWSIZE retry converts string fields and succeeds', async () => {
  jest.clearAllMocks();
  sfcalls.setwindow(electron.mainWindow);
  sfcalls.setPreferences(buildTablePrefs);
  resetTypeResolver();

  sfcalls.__set__('proposedSchema', {
    BigTable: {
      Field1: {
        name: 'Field1', type: 'string', size: 255, defaultValue: null, externalId: false,
      },
      Field2: {
        name: 'Field2', type: 'phone', size: 40, defaultValue: null, externalId: false,
      },
    },
  });

  const rowsizeError = {
    code: 'ER_TOO_BIG_ROWSIZE', message: 'Row size too large', errno: 1118, sql: '',
  };
  const createTableMock = jest.fn()
    .mockRejectedValueOnce(rowsizeError)
    .mockResolvedValueOnce(true);
  const mockSchema = { createTable: createTableMock };
  const mockDb = { schema: mockSchema, destroy: jest.fn().mockResolvedValue() };
  sfcalls.__set__('createKnexConnection', jest.fn().mockReturnValue(mockDb));
  sfcalls.__set__('validateConnection', jest.fn().mockResolvedValue([{ isUp: 1 }]));

  const mockEvent = { sender: electron.mainWindow.webContents };
  sfcalls.handlers.knex_schema(mockEvent, {
    type: 'mysql', host: 'localhost', username: 'u', password: 'p', dbname: 'db', port: 3306,
  });

  // Allow nested async retry chains to settle.
  await new Promise((resolve) => { process.nextTick(resolve); });
  await new Promise((resolve) => { process.nextTick(resolve); });
  await new Promise((resolve) => { process.nextTick(resolve); });

  // createTable should have been called twice (initial attempt + retry).
  expect(createTableMock).toHaveBeenCalledTimes(2);

  // String-resolving fields should have been converted to text.
  const schema = sfcalls.__get__('proposedSchema');
  expect(schema.BigTable.Field1.type).toBe('text');
  expect(schema.BigTable.Field2.type).toBe('text');

  // After the retry succeeds, response_db_generated should report success.
  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_db_generated',
    expect.objectContaining({
      status: true,
      message: 'Database created',
      responses: { BigTable: true },
    }),
  );
});

test('Test buildDatabase ER_TOO_MANY_KEYS marks table success and sends response_db_generated', async () => {
  jest.clearAllMocks();
  sfcalls.setwindow(electron.mainWindow);
  sfcalls.setPreferences(buildTablePrefs);
  resetTypeResolver();

  sfcalls.__set__('proposedSchema', {
    WideTable: {
      Id: {
        name: 'Id', type: 'id', size: 18, defaultValue: null, externalId: false,
      },
    },
  });

  const tooManyKeysError = {
    code: 'ER_TOO_MANY_KEYS', message: 'Too many keys', errno: 1069, sql: '',
  };
  const mockSchema = { createTable: jest.fn().mockRejectedValue(tooManyKeysError) };
  const mockDb = { schema: mockSchema, destroy: jest.fn().mockResolvedValue() };
  sfcalls.__set__('createKnexConnection', jest.fn().mockReturnValue(mockDb));
  sfcalls.__set__('validateConnection', jest.fn().mockResolvedValue([{ isUp: 1 }]));

  const mockEvent = { sender: electron.mainWindow.webContents };
  sfcalls.handlers.knex_schema(mockEvent, {
    type: 'mysql', host: 'localhost', username: 'u', password: 'p', dbname: 'db', port: 3306,
  });

  await new Promise((resolve) => { process.nextTick(resolve); });
  await new Promise((resolve) => { process.nextTick(resolve); });

  // ER_TOO_MANY_KEYS marks the table successful (table was created, just missing some indexes).
  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_db_generated',
    expect.objectContaining({
      status: true,
      message: 'Database created',
      responses: { WideTable: true },
    }),
  );
});

test('Test buildDatabase connection failure sends response_db_generated with status false', async () => {
  jest.clearAllMocks();
  sfcalls.setwindow(electron.mainWindow);
  sfcalls.setPreferences(buildTablePrefs);

  sfcalls.__set__('proposedSchema', {
    Account: {
      Id: {
        name: 'Id', type: 'id', size: 18, defaultValue: null, externalId: false,
      },
    },
  });

  const mockDb = { schema: {}, destroy: jest.fn().mockResolvedValue() };
  sfcalls.__set__('createKnexConnection', jest.fn().mockReturnValue(mockDb));
  sfcalls.__set__('validateConnection', jest.fn().mockRejectedValue(new Error('connection refused')));

  const mockEvent = { sender: electron.mainWindow.webContents };
  sfcalls.handlers.knex_schema(mockEvent, {
    type: 'mysql', host: 'localhost', username: 'u', password: 'p', dbname: 'db', port: 3306,
  });

  await new Promise((resolve) => { process.nextTick(resolve); });
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_db_generated',
    expect.objectContaining({
      status: false,
      message: expect.stringContaining('connection refused'),
    }),
  );
});

/**
 * Runs buildDatabase against a stubbed knex instance and collects what it sent.
 * @param {Object} schema stub for db.schema.
 * @param {Array} tables names of the tables to put in the proposed schema.
 * @param {Object} settings connection settings to add to the defaults.
 * @returns {Object} the finish messages, error log messages, pool size, and db stub.
 */
const runBuild = async (schema, tables, settings = {}) => {
  jest.clearAllMocks();
  sfcalls.setwindow(electron.mainWindow);
  sfcalls.setPreferences(buildTablePrefs);
  sfcalls.__set__('proposedSchema', Object.fromEntries(tables.map((name) => [name, {}])));
  const db = { schema, destroy: jest.fn().mockResolvedValue() };
  const createConnection = jest.fn().mockReturnValue(db);
  sfcalls.__set__('createKnexConnection', createConnection);
  sfcalls.__set__('validateConnection', jest.fn().mockResolvedValue([{ isUp: 1 }]));

  await sfcalls.__get__('buildDatabase')({ type: 'mysql', ...settings });

  const sent = electron.mainWindow.webContents.send.mock.calls;
  return {
    db,
    pool: createConnection.mock.calls[0][0].pool,
    finished: sent.filter(([channel]) => channel === 'response_db_generated').map(([, data]) => data),
    errors: sent.filter(([channel, data]) => channel === 'log_message' && data.channel === 'Error')
      .map(([, data]) => data.message),
  };
};

/**
 * Creates the error a database driver raises when the server refuses a connection.
 * @returns {Error} the refused connection error.
 */
const refusedError = () => Object.assign(new Error('connect ECONNREFUSED'), { code: 'ECONNREFUSED', syscall: 'connect' });

const manyTables = Array.from({ length: 25 }, (_, i) => `Table${i}`);

test('Test buildDatabase finishes and names the table when a drop fails', async () => {
  const schema = {
    dropTableIfExists: jest.fn((table) => (table === 'Contact'
      ? Promise.reject(new Error('access denied')) : Promise.resolve())),
    createTable: jest.fn().mockResolvedValue(true),
  };
  const result = await runBuild(schema, ['Account', 'Contact', 'Lead'], { overwrite: true });

  expect(result.finished).toHaveLength(1);
  expect(result.finished[0].responses).toEqual({ Account: true, Contact: false, Lead: true });
  expect(result.errors).toEqual(['Error dropping existing table Contact: access denied']);
  expect(schema.createTable).toHaveBeenCalledTimes(2);
  expect(result.db.destroy).toHaveBeenCalledTimes(1);
});

test('Test buildDatabase names the table when a create fails', async () => {
  const schema = { createTable: jest.fn().mockRejectedValue(new Error('no permission')) };
  const result = await runBuild(schema, ['Account']);

  expect(result.finished[0].responses).toEqual({ Account: false });
  expect(result.errors[0]).toContain('creating table Account: no permission');
});

test.each([['mysql', 10], ['postgres', 10], ['sqlite3', 1]])('Test buildDatabase on %s builds at most %i tables at once', async (type, limit) => {
  let running = 0;
  let peak = 0;
  const schema = {
    createTable: jest.fn(async () => {
      running += 1;
      peak = Math.max(peak, running);
      await new Promise((resolve) => { setImmediate(resolve); });
      running -= 1;
    }),
  };
  const result = await runBuild(schema, manyTables, { type });

  expect(result.pool).toBe(limit);
  expect(peak).toBe(limit);
  expect(Object.keys(result.finished[0].responses)).toHaveLength(manyTables.length);
  expect(Object.values(result.finished[0].responses).every(Boolean)).toBe(true);
});

test('Test buildDatabase completes when the server allows fewer connections than workers', async () => {
  let running = 0;
  const schema = {
    createTable: jest.fn(async () => {
      if (running >= 3) { throw refusedError(); }
      running += 1;
      await new Promise((resolve) => { setImmediate(resolve); });
      running -= 1;
    }),
  };
  const result = await runBuild(schema, manyTables);

  expect(Object.keys(result.finished[0].responses)).toHaveLength(manyTables.length);
  expect(Object.values(result.finished[0].responses).every(Boolean)).toBe(true);
  expect(result.errors).toEqual([]);
});

test('Test buildDatabase retries a refused table after the other workers have finished', async () => {
  let attempts = 0;
  const schema = {
    createTable: jest.fn(async (table) => {
      if (table === 'Contact') {
        attempts += 1;
        if (attempts === 1) {
          await new Promise((resolve) => { setImmediate(resolve); });
          throw refusedError();
        }
      }
    }),
  };
  const result = await runBuild(schema, ['Account', 'Contact']);

  expect(attempts).toBe(2);
  expect(result.finished[0].responses).toEqual({ Account: true, Contact: true });
});

test('Test buildDatabase gives up and names every table when the server is lost', async () => {
  const schema = {
    dropTableIfExists: jest.fn().mockImplementation(() => Promise.reject(refusedError())),
    createTable: jest.fn(),
  };
  const result = await runBuild(schema, manyTables, { overwrite: true });

  expect(result.finished).toHaveLength(1);
  expect(Object.keys(result.finished[0].responses).sort()).toEqual([...manyTables].sort());
  expect(Object.values(result.finished[0].responses).some(Boolean)).toBe(false);
  expect(result.errors).toHaveLength(1);
  manyTables.forEach((table) => expect(result.errors[0]).toContain(table));
  expect(schema.createTable).not.toHaveBeenCalled();
});

test('Test buildDatabase reports a failure when the connection cannot be created', async () => {
  jest.clearAllMocks();
  sfcalls.setwindow(electron.mainWindow);
  sfcalls.__set__('proposedSchema', { Account: {} });
  sfcalls.__set__('createKnexConnection', jest.fn(() => { throw new Error('missing driver'); }));

  await sfcalls.__get__('buildDatabase')({ type: 'mysql' });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_db_generated',
    expect.objectContaining({ status: false, message: expect.stringContaining('missing driver') }),
  );
});

// ==========================================
// saveSchemaToFile tests
// ==========================================

test('Test saveSchemaToFile calls showSaveDialog with correct options', async () => {
  jest.clearAllMocks();
  const saveSchemaToFile = sfcalls.__get__('saveSchemaToFile');
  sfcalls.setwindow(electron.mainWindow);

  jest.spyOn(fs, 'writeFile').mockImplementationOnce((_path, _data, callback) => {
    callback(null);
  });

  saveSchemaToFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.dialog.showSaveDialog).toHaveBeenCalledWith(
    electron.mainWindow,
    expect.objectContaining({ title: 'Save Schema To' }),
  );
});

test('Test saveSchemaToFile success path writes JSON and logs info', async () => {
  jest.clearAllMocks();
  const saveSchemaToFile = sfcalls.__get__('saveSchemaToFile');
  sfcalls.setwindow(electron.mainWindow);

  const schemaData = { Contact: { Name: { name: 'Name', type: 'string', size: 80 } } };
  sfcalls.__set__('proposedSchema', schemaData);

  // Default mock returns 'path/to/save/file' (no .json extension — triggers auto-append).
  const writeFileSpy = jest.spyOn(fs, 'writeFile').mockImplementationOnce((_path, _data, callback) => {
    callback(null);
  });

  saveSchemaToFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  // The path written must end with .json.
  expect(writeFileSpy).toHaveBeenCalledWith(
    expect.stringMatching(/\.json$/),
    JSON.stringify(schemaData),
    expect.any(Function),
  );

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'log_message',
    expect.objectContaining({ sender: 'Save', channel: 'Info' }),
  );
});

test('Test saveSchemaToFile does not append .json when extension already present', async () => {
  jest.clearAllMocks();
  const saveSchemaToFile = sfcalls.__get__('saveSchemaToFile');
  sfcalls.setwindow(electron.mainWindow);

  electron.dialog.showSaveDialog.mockResolvedValueOnce({
    filePath: '/path/to/schema.json',
    canceled: false,
  });

  const writeFileSpy = jest.spyOn(fs, 'writeFile').mockImplementationOnce((_path, _data, callback) => {
    callback(null);
  });

  saveSchemaToFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  // The path should be exactly as provided — no double extension.
  expect(writeFileSpy).toHaveBeenCalledWith(
    '/path/to/schema.json',
    expect.any(String),
    expect.any(Function),
  );
});

test('Test saveSchemaToFile does nothing when dialog is canceled', async () => {
  jest.clearAllMocks();
  const saveSchemaToFile = sfcalls.__get__('saveSchemaToFile');
  sfcalls.setwindow(electron.mainWindow);

  electron.dialog.showSaveDialog.mockResolvedValueOnce(electron.mockDialogSaveCanceled);
  const writeFileSpy = jest.spyOn(fs, 'writeFile');

  saveSchemaToFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(writeFileSpy).not.toHaveBeenCalled();
  expect(electron.mainWindow.webContents.send).not.toHaveBeenCalled();
});

test('Test saveSchemaToFile logs error when fs.writeFile fails', async () => {
  jest.clearAllMocks();
  const saveSchemaToFile = sfcalls.__get__('saveSchemaToFile');
  sfcalls.setwindow(electron.mainWindow);

  jest.spyOn(fs, 'writeFile').mockImplementationOnce((_path, _data, callback) => {
    callback(new Error('EACCES: permission denied'));
  });

  saveSchemaToFile();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'log_message',
    expect.objectContaining({
      sender: 'Save',
      channel: 'Error',
      message: expect.stringContaining('Unable to save'),
    }),
  );
});

// ==========================================
// IPC handler wrappers: load_schema / save_schema
// ==========================================

test('Test load_schema handler delegates to loadSchemaFromFile', async () => {
  jest.clearAllMocks();
  sfcalls.setwindow(electron.mainWindow);

  const mockLoad = jest.fn();
  sfcalls.__set__('loadSchemaFromFile', mockLoad);

  const mockEvent = { sender: electron.mainWindow.webContents };
  sfcalls.handlers.load_schema(mockEvent, {});

  expect(mockLoad).toHaveBeenCalledTimes(1);

  // Restore the real implementation so later tests are unaffected.
  sfcalls.__set__('loadSchemaFromFile', sfcalls.__get__('loadSchemaFromFile'));
});

test('Test save_schema handler delegates to saveSchemaToFile', async () => {
  jest.clearAllMocks();
  sfcalls.setwindow(electron.mainWindow);

  const mockSave = jest.fn();
  sfcalls.__set__('saveSchemaToFile', mockSave);

  const mockEvent = { sender: electron.mainWindow.webContents };
  sfcalls.handlers.save_schema(mockEvent, {});

  expect(mockSave).toHaveBeenCalledTimes(1);

  sfcalls.__set__('saveSchemaToFile', sfcalls.__get__('saveSchemaToFile'));
});

// ==========================================
// saveSqlite3File tests
// ==========================================

test('Test saveSqlite3File calls showSaveDialog with correct options', async () => {
  jest.clearAllMocks();
  const saveSqlite3File = sfcalls.__get__('saveSqlite3File');
  sfcalls.setwindow(electron.mainWindow);

  // Default mock returns 'path/to/save/file' (no known extension — .sqlite will be appended).
  saveSqlite3File();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.dialog.showSaveDialog).toHaveBeenCalledWith(
    electron.mainWindow,
    expect.objectContaining({ title: 'Select Sqlite3 Database Location' }),
  );
});

test('Test saveSqlite3File appends .sqlite when no recognized extension is given', async () => {
  jest.clearAllMocks();
  const saveSqlite3File = sfcalls.__get__('saveSqlite3File');
  sfcalls.setwindow(electron.mainWindow);

  // Default mock gives 'path/to/save/file' — no sqlite/db/sqlite3 extension.
  saveSqlite3File();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_sqlite3_file',
    expect.objectContaining({
      status: false,
      message: 'Sqlite3 File Selected',
      response: { filePath: 'path/to/save/file.sqlite' },
    }),
  );
});

test('Test saveSqlite3File keeps .sqlite extension unchanged', async () => {
  jest.clearAllMocks();
  const saveSqlite3File = sfcalls.__get__('saveSqlite3File');
  sfcalls.setwindow(electron.mainWindow);

  electron.dialog.showSaveDialog.mockResolvedValueOnce({
    filePath: '/data/mydb.sqlite',
    canceled: false,
  });

  saveSqlite3File();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_sqlite3_file',
    expect.objectContaining({
      response: { filePath: '/data/mydb.sqlite' },
    }),
  );
});

test('Test saveSqlite3File keeps .db extension unchanged', async () => {
  jest.clearAllMocks();
  const saveSqlite3File = sfcalls.__get__('saveSqlite3File');
  sfcalls.setwindow(electron.mainWindow);

  electron.dialog.showSaveDialog.mockResolvedValueOnce({
    filePath: '/data/mydb.db',
    canceled: false,
  });

  saveSqlite3File();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_sqlite3_file',
    expect.objectContaining({
      response: { filePath: '/data/mydb.db' },
    }),
  );
});

test('Test saveSqlite3File keeps .sqlite3 extension unchanged', async () => {
  jest.clearAllMocks();
  const saveSqlite3File = sfcalls.__get__('saveSqlite3File');
  sfcalls.setwindow(electron.mainWindow);

  electron.dialog.showSaveDialog.mockResolvedValueOnce({
    filePath: '/data/mydb.sqlite3',
    canceled: false,
  });

  saveSqlite3File();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'response_sqlite3_file',
    expect.objectContaining({
      response: { filePath: '/data/mydb.sqlite3' },
    }),
  );
});

test('Test saveSqlite3File does nothing when dialog is canceled', async () => {
  jest.clearAllMocks();
  const saveSqlite3File = sfcalls.__get__('saveSqlite3File');
  sfcalls.setwindow(electron.mainWindow);

  electron.dialog.showSaveDialog.mockResolvedValueOnce(electron.mockDialogSaveCanceled);

  saveSqlite3File();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).not.toHaveBeenCalled();
});

test('Test saveSqlite3File logs error when dialog rejects', async () => {
  jest.clearAllMocks();
  const saveSqlite3File = sfcalls.__get__('saveSqlite3File');
  sfcalls.setwindow(electron.mainWindow);

  electron.dialog.showSaveDialog.mockRejectedValueOnce(new Error('dialog crashed'));

  saveSqlite3File();
  await new Promise((resolve) => { process.nextTick(resolve); });

  expect(electron.mainWindow.webContents.send).toHaveBeenCalledWith(
    'log_message',
    expect.objectContaining({
      sender: 'Save',
      channel: 'Error',
      message: expect.stringContaining('dialog crashed'),
    }),
  );
});

test('Test select_sqlite3_location handler delegates to saveSqlite3File', () => {
  jest.clearAllMocks();
  sfcalls.setwindow(electron.mainWindow);

  const mockFn = jest.fn();
  sfcalls.__set__('saveSqlite3File', mockFn);

  const mockEvent = { sender: electron.mainWindow.webContents };
  sfcalls.handlers.select_sqlite3_location(mockEvent, {});

  expect(mockFn).toHaveBeenCalledTimes(1);

  sfcalls.__set__('saveSqlite3File', sfcalls.__get__('saveSqlite3File'));
});
