import examples from './example-contracts.json'
import {parseContractMetadata} from '../src/index.js'

describe('Parser', () => {
    const cases = Object.entries(examples).map(([key, props]) => ({key, wasm: props.wasm, expected: props.interface}))
    test.each(cases)('parse "$key" meta', ({key, wasm, expected}) => {
        const parsed = parseContractMetadata(Buffer.from(wasm, 'base64'))
        expect(parsed).toEqual(expected)
    })
})