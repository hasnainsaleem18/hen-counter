import { useEffect } from 'react'
import { useRouteError } from 'react-router'
import { report } from '@/alerts'
import { Button } from '@/ui/Button'
import { errorWords } from '@/screens/errorWords'
import { PlainPage } from '@/screens/PlainPage'
import styles from './Alone.module.css'

/** Something in the app broke. The records are safe, so the way back is to start again. */
export function Crash() {
  const error = useRouteError()
  useEffect(() => {
    console.error(error)
    report(error)
  }, [error])
  return (
    <PlainPage title="This page stopped" hen>
      <p role="alert">
        {errorWords(error) ?? 'Load the page again. If it stops again, close the app and open it once more.'}
      </p>
      <div className={styles.buttons}>
        <Button look="main" onClick={() => window.location.reload()}>
          Load again
        </Button>
        <Button onClick={() => window.location.assign('/')}>Go to the start</Button>
      </div>
    </PlainPage>
  )
}
