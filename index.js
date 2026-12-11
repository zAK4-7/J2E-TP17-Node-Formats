const fs = require('fs');
const convert = require('xml-js');
const protobuf = require('protobufjs');

// ---------------------------------------------------------------------------
// 1. Load the Protobuf contract and resolve the root message type
// ---------------------------------------------------------------------------
const root = protobuf.loadSync('employee.proto');
// A typo here (Employee instead of Employees) throws immediately
const EmployeeList = root.lookupType('Employees');

// ---------------------------------------------------------------------------
// 2. Data set shared by the three formats
// ---------------------------------------------------------------------------
const employees = [
  { id: 1, name: 'Ali', salary: 9000 },
  { id: 2, name: 'Kamal', salary: 22000 },
  { id: 3, name: 'Amal', salary: 23000 }
];

// Root object matching the "Employees" message: a single field "employee"
const jsonObject = { employee: employees };

// ---------------------------------------------------------------------------
// 3. Helpers
// ---------------------------------------------------------------------------

/**
 * Times a synchronous function. Async work must be resolved before the call,
 * otherwise the measured value is a Promise and the written file stays empty.
 */
function measure(label, fn) {
  const start = process.hrtime.bigint();
  const result = fn();
  const end = process.hrtime.bigint();
  if (result && typeof result.then === 'function') {
    throw new Error(label + ' returned a Promise: measure() only supports sync work');
  }
  return { label: label, result: result, ms: Number(end - start) / 1e6 };
}

/**
 * Converts a plain object/array into the shape xml-js expects in compact mode:
 *  - an object becomes a node whose keys are child element names
 *  - an array becomes a node with one entry per child of the same name
 *  - a primitive becomes { _text: value }
 */
function toCompact(node) {
  if (Array.isArray(node)) {
    // One child element per array entry, all sharing the same name
    const list = node.map(toCompact);
    return list.length === 1 ? list[0] : list;
  }
  if (node !== null && typeof node === 'object') {
    const out = {};
    Object.keys(node).forEach((key) => {
      out[key] = toCompact(node[key]);
    });
    return out;
  }
  return { _text: node };
}

/**
 * JSON -> XML. "employees" wraps the repeated "employee" elements, giving the
 * document a single root as XML requires.
 */
function toXml(obj) {
  return convert.js2xml({ employees: { employee: obj.employee } }, { compact: true, spaces: 2 });
}

// ---------------------------------------------------------------------------
// 4. Encode / decode in each format
// ---------------------------------------------------------------------------
const jsonEncode = measure('json-encode', () => JSON.stringify(jsonObject, null, 2));
const jsonDecode = measure('json-decode', () => JSON.parse(jsonEncode.result));

const xmlEncode = measure('xml-encode', () => toXml(jsonObject));
const xmlDecode = measure('xml-decode', () => convert.xml2js(xmlEncode.result, { compact: true }));

const pbEncode = measure('protobuf-encode', () => {
  const errMsg = EmployeeList.verify(jsonObject);
  if (errMsg) throw Error(errMsg);
  const message = EmployeeList.create(jsonObject);
  return Buffer.from(EmployeeList.encode(message).finish());
});
const pbDecode = measure('protobuf-decode', () => EmployeeList.decode(pbEncode.result).toJSON());

// ---------------------------------------------------------------------------
// 5. Write the files to disk
// ---------------------------------------------------------------------------
fs.writeFileSync('data.json', jsonEncode.result, 'utf8');
fs.writeFileSync('data.xml', xmlEncode.result, 'utf8');
fs.writeFileSync('data.pb', pbEncode.result);

// ---------------------------------------------------------------------------
// 6. Report
// ---------------------------------------------------------------------------
const sizeOf = (file) => fs.statSync(file).size;

const rows = [
  ['JSON', 'data.json', sizeOf('data.json'), jsonEncode.ms, jsonDecode.ms],
  ['XML', 'data.xml', sizeOf('data.xml'), xmlEncode.ms, xmlDecode.ms],
  ['Protobuf', 'data.pb', sizeOf('data.pb'), pbEncode.ms, pbDecode.ms]
];

console.log('\n=== Comparison: JSON vs XML vs Protobuf ===\n');
console.log('Format   | File      | Size (bytes) | Encode (ms) | Decode (ms)');
console.log('---------|-----------|--------------|-------------|------------');
rows.forEach((r) => {
  const name = r[0], file = r[1], size = r[2], enc = r[3], dec = r[4];
  console.log(
    name.padEnd(8) + ' | ' + file.padEnd(9) + ' | ' + String(size).padStart(12) +
    ' | ' + enc.toFixed(4).padStart(11) + ' | ' + dec.toFixed(4).padStart(11)
  );
});

const jsonSize = sizeOf('data.json');
const xmlSize = sizeOf('data.xml');
const pbSize = sizeOf('data.pb');
console.log('\nSize ratios compared to Protobuf:');
console.log('  JSON : x' + (jsonSize / pbSize).toFixed(2));
console.log('  XML  : x' + (xmlSize / pbSize).toFixed(2));

// Sanity check: no format may produce an empty file
if (jsonSize === 0 || xmlSize === 0 || pbSize === 0) {
  throw new Error('One of the three files is empty: check the encoding helpers');
}

const jsonCount = jsonDecode.result.employee.length;
const xmlCount = xmlDecode.result.employees.employee.length;
const pbCount = pbDecode.result.employee.length;
console.log('\nRound-trip: JSON ' + jsonCount + ', XML ' + xmlCount + ', Protobuf ' + pbCount + ' employees');
console.log('Files written: data.json, data.xml, data.pb');