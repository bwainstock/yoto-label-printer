import { describe, expect, it } from 'vitest'
import { sendJob } from './ble'

function fakeCharacteristic(properties: { write: boolean; writeWithoutResponse: boolean }) {
  const writes: { bytes: number[]; waited: boolean }[] = []
  const record = (waited: boolean) => async (chunk: Uint8Array) => {
    writes.push({ bytes: [...chunk], waited })
  }
  const characteristic = {
    properties,
    writeValueWithResponse: record(true),
    writeValueWithoutResponse: record(false),
  } as unknown as BluetoothRemoteGATTCharacteristic
  return { characteristic, writes }
}

const job = Uint8Array.from({ length: 180 * 9 + 5 }, (_, index) => index % 251)

describe('sending a BLE print job', () => {
  it('keeps bytes in order and waits every eighth write and at the end', async () => {
    const { characteristic, writes } = fakeCharacteristic({
      write: true,
      writeWithoutResponse: true,
    })
    await sendJob(characteristic, job, () => undefined)

    expect(writes.flatMap(({ bytes }) => bytes)).toEqual([...job])
    expect(writes.map(({ waited }) => waited)).toEqual([
      ...Array(7).fill(false),
      true,
      false,
      true,
    ])
  })

  it('waits for every reply when required by the printer', async () => {
    const { characteristic, writes } = fakeCharacteristic({
      write: true,
      writeWithoutResponse: false,
    })
    await sendJob(characteristic, job, () => undefined)

    expect(writes.every(({ waited }) => waited)).toBe(true)
  })
})
