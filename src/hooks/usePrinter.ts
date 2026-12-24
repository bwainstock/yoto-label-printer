import { useCallback, useEffect, useRef, useState } from 'react'
import {
  choosePrinter,
  connectPrinter,
  isBluetoothSupported,
  isChooserCancelled,
  sendJob,
  type PrinterConnection,
} from '../printer/ble'

export type PrinterStatus =
  | 'unsupported'
  | 'disconnected'
  | 'connecting'
  | 'ready'
  | 'printing'

async function keepScreenAwake(): Promise<() => void> {
  try {
    const lock = await navigator.wakeLock.request('screen')
    return () => void lock.release().catch(() => undefined)
  } catch {
    return () => undefined
  }
}

export function usePrinter(onLost: () => void) {
  const [status, setStatus] = useState<PrinterStatus>(() =>
    isBluetoothSupported() ? 'disconnected' : 'unsupported',
  )
  const [progress, setProgress] = useState(0)
  const [name, setName] = useState<string | null>(null)
  const deviceRef = useRef<BluetoothDevice | null>(null)
  const connectionRef = useRef<PrinterConnection | null>(null)
  const onLostRef = useRef(onLost)

  useEffect(() => {
    onLostRef.current = onLost
  }, [onLost])

  const handleDisconnected = useCallback(() => {
    const wasConnected = connectionRef.current !== null
    connectionRef.current = null
    setStatus('disconnected')
    if (wasConnected) onLostRef.current()
  }, [])

  const forgetDevice = useCallback(() => {
    const device = deviceRef.current
    deviceRef.current = null
    connectionRef.current = null
    device?.removeEventListener('gattserverdisconnected', handleDisconnected)
    device?.gatt?.disconnect()
  }, [handleDisconnected])

  useEffect(() => forgetDevice, [forgetDevice])

  const connect = useCallback(
    async (another = false): Promise<boolean> => {
      const previousStatus = connectionRef.current ? 'ready' : 'disconnected'
      setStatus('connecting')
      try {
        let device = another ? null : deviceRef.current
        if (!device) {
          const chosen = await choosePrinter()
          if (chosen !== deviceRef.current) forgetDevice()
          device = chosen
          device.removeEventListener('gattserverdisconnected', handleDisconnected)
          device.addEventListener('gattserverdisconnected', handleDisconnected)
          deviceRef.current = device
        }
        connectionRef.current = await connectPrinter(device)
        setName(device.name ?? 'PL70e-BT')
        setStatus('ready')
        return true
      } catch (error) {
        if (isChooserCancelled(error)) {
          setStatus(previousStatus)
          return false
        }
        forgetDevice()
        setStatus('disconnected')
        throw error
      }
    },
    [forgetDevice, handleDisconnected],
  )

  const disconnect = useCallback(() => {
    forgetDevice()
    setStatus('disconnected')
  }, [forgetDevice])

  const print = useCallback(
    async (job: Uint8Array<ArrayBuffer>): Promise<Error | null> => {
      const connection = connectionRef.current
      if (!connection?.device.gatt?.connected) {
        return new Error("The printer isn't connected.")
      }

      setStatus('printing')
      setProgress(0)
      const allowSleep = await keepScreenAwake()
      let error: Error | null = null
      try {
        await sendJob(connection.characteristic, job, (sentBytes) => {
          setProgress(sentBytes / job.length)
        })
      } catch (cause) {
        error = cause instanceof Error ? cause : new Error('The printer stopped answering.')
      } finally {
        allowSleep()
        setProgress(0)
        setStatus(connectionRef.current ? 'ready' : 'disconnected')
      }
      return error
    },
    [],
  )

  return { status, name, progress, connect, disconnect, print }
}
