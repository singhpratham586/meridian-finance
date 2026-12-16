import { parseFile, validateFile } from './workbook.ts'
import { WorkbookReview } from './review.ts'
import type { Request, Response } from './review.ts'

// A fresh worker retains the selected workbook only until import or cancellation.
let book: WorkbookReview
const send = (value:Response) => self.postMessage(value)
self.onmessage = async ({data}: MessageEvent<Request>) => {
  try {
    if (data.type === 'open') {
      validateFile(data.file.name,data.file.size)
      book = new WorkbookReview(parseFile(data.file.name,await data.file.arrayBuffer()))
      send({type:'review',review:book.select(0)})
    } else if (data.type === 'sheet') {
      send({type:'review',review:book.select(data.index,data.header)})
    } else if (data.type === 'profile') {
      send({type:'review',review:book.update(data.settings)})
    } else {
      send({type:'rows',rows:book.finish(data.currency)})
    }
  } catch (error) {
    send({type:'error',message:error instanceof Error ? error.message : 'Could not process this file.'})
  }
}
