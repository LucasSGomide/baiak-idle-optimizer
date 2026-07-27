import { Inject, Injectable } from '@nestjs/common';

import { CAPTURE_DAO, type CaptureDao, type CaptureListItemReadModel } from '../dao/capture.dao';

/** Every capture with the state it covers — the read behind `GET /captures`. */
@Injectable()
export class ListCapturesUseCase {
  constructor(@Inject(CAPTURE_DAO) private readonly captureDao: CaptureDao) {}

  async execute(): Promise<CaptureListItemReadModel[]> {
    return this.captureDao.listCaptures();
  }
}
