import { SnapshotCharactersResponseDto } from '../dto/snapshot-characters-response.dto';
import { toSnapshotCharactersResponse } from './snapshot-characters.mapper';

describe('toSnapshotCharactersResponse', () => {
  it('should carry the use case counts onto the DTO unchanged', () => {
    const response = toSnapshotCharactersResponse({ seen: 4, inserted: 3, deduplicated: 1 });

    expect(response).toBeInstanceOf(SnapshotCharactersResponseDto);
    expect({ ...response }).toEqual({ seen: 4, inserted: 3, deduplicated: 1 });
  });

  it('should map a run that wrote nothing without inventing a figure', () => {
    const response = toSnapshotCharactersResponse({ seen: 0, inserted: 0, deduplicated: 0 });

    expect({ ...response }).toEqual({ seen: 0, inserted: 0, deduplicated: 0 });
  });

  // Doc 17 recorded static DTO factories as drift; the mapper above is the only builder there is.
  it('should be the only builder — the DTO declares no static factory', () => {
    expect(SnapshotCharactersResponseDto).not.toHaveProperty('from');
  });
});
