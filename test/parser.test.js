import {xdr} from '@stellar/stellar-sdk'
import examples from './example-contracts.json' with {type: 'json'}
import {parseContractMetadata} from '../src/index.js'

describe('Parser', () => {
    const cases = Object.entries(examples).map(([key, props]) => ({key, wasm: props.wasm, expected: props.interface}))
    test.each(cases)('parse "$key" meta', ({key, wasm, expected}) => {
        const parsed = parseContractMetadata(Buffer.from(wasm, 'base64'))
        expect(parsed).toEqual(expected)
    })

    test('parse spec with type names longer than 60 chars (protocol 30)', () => {
        const structName = 'LongStructName'.padEnd(120, 'X')
        const spec = [
            xdr.ScSpecEntry.scSpecEntryUdtStructV0(new xdr.ScSpecUdtStructV0({
                doc: '',
                lib: '',
                name: structName,
                fields: [new xdr.ScSpecUdtStructFieldV0({doc: '', name: 'amount', type: xdr.ScSpecTypeDef.scSpecTypeI128()})]
            })),
            xdr.ScSpecEntry.scSpecEntryFunctionV0(new xdr.ScSpecFunctionV0({
                doc: '',
                name: 'deposit',
                inputs: [new xdr.ScSpecFunctionInputV0({
                    doc: '',
                    name: 'params',
                    type: xdr.ScSpecTypeDef.scSpecTypeUdt(new xdr.ScSpecTypeUdt({name: structName}))
                })],
                outputs: []
            }))
        ]
        const wasm = buildWasm({contractspecv0: Buffer.concat(spec.map(e => e.toXdr()))})
        expect(parseContractMetadata(wasm)).toEqual({
            structs: {
                [structName]: {fields: {amount: {type: 'i128'}}}
            },
            functions: {
                deposit: {inputs: [{name: 'params', type: structName}], outputs: []}
            }
        })
    })

    test.each(['.debug_loc', 'producers.v1', 'with space', '', '\u0000\u0001'])('skip section with unsupported name "%s" and read the rest', name => {
        const wasm = buildWasm({before: Buffer.from('a'), [name]: Buffer.from('skipped contents'), after: Buffer.from('b')})
        expect(parseContractMetadata(wasm)).toEqual({before: 'a', after: 'b'})
    })

    test('section name length exceeds the section', () => {
        const malformed = Buffer.from([0, 3, 100, 0x61, 0x62]) //name length is 100 in a section of 3 bytes
        const wasm = Buffer.concat([buildWasm({before: Buffer.from('a')}), malformed, buildWasm({after: Buffer.from('b')}).subarray(8)])
        expect(parseContractMetadata(wasm)).toMatchObject({before: 'a', after: 'b'})
    })
})

/**
 * Build a minimal WASM binary containing only custom sections
 * @param {Object<string, Buffer>} customSections
 * @return {Buffer}
 */
function buildWasm(customSections) {
    const parts = [Buffer.from('0061736d01000000', 'hex')] //magic + version
    for (const [name, contents] of Object.entries(customSections)) {
        const payload = Buffer.concat([encodeVarUint32(name.length), Buffer.from(name), contents])
        parts.push(Buffer.from([0]), encodeVarUint32(payload.length), payload)
    }
    return Buffer.concat(parts)
}

function encodeVarUint32(value) {
    const bytes = []
    do {
        let byte = value & 0x7f
        value >>>= 7
        if (value) {
            byte |= 0x80
        }
        bytes.push(byte)
    } while (value)
    return Buffer.from(bytes)
}
