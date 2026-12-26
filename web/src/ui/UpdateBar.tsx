import { useContext } from 'react'
import { Button } from './Button'
import { Notice } from './Notice'
import { NewVersion } from './update'

export function UpdateBar() {
  const version = useContext(NewVersion)
  if (!version) return null
  return (
    <Notice
      icon="download"
      action={
        <Button look="plain" small onClick={version.use}>
          Update
        </Button>
      }
    >
      New version.
    </Notice>
  )
}
