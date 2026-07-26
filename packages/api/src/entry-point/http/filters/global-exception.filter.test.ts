import type { ArgumentsHost } from '@nestjs/common';
import { HttpStatus, Logger, NotFoundException } from '@nestjs/common';

import { GlobalExceptionFilter } from './global-exception.filter';

function makeSut() {
  const mockResponse = {
    status: jest.fn().mockReturnThis(),
    send: jest.fn().mockReturnThis(),
  };

  const mockRequest = { method: 'GET', url: '/characters' };

  const mockHost = {
    switchToHttp: () => ({
      getResponse: () => mockResponse,
      getRequest: () => mockRequest,
    }),
  } as unknown as ArgumentsHost;

  const sut = new GlobalExceptionFilter();

  return { sut, mockHost, mockRequest, mockResponse };
}

describe('GlobalExceptionFilter', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('catch', () => {
    it('should answer a bare 500 carrying no detail from a non-HttpException', () => {
      const { sut, mockHost, mockResponse } = makeSut();
      jest.spyOn(Logger.prototype, 'error').mockImplementation();

      sut.catch(new Error('connection string postgres://user:hunter2@db'), mockHost);

      expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.INTERNAL_SERVER_ERROR);
      expect(mockResponse.send).toHaveBeenCalledWith({
        statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
        message: 'Internal server error',
      });
      expect(JSON.stringify(mockResponse.send.mock.calls)).not.toContain('hunter2');
    });

    it('should log the unhandled exception with the request context', () => {
      const { sut, mockHost } = makeSut();
      const logSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation();
      const error = new Error('any-failure');

      sut.catch(error, mockHost);

      expect(logSpy).toHaveBeenCalledWith('Unhandled exception', {
        method: 'GET',
        url: '/characters',
        error,
      });
    });

    it('should let an HttpException through with its own status and body', () => {
      const { sut, mockHost, mockResponse } = makeSut();
      const exception = new NotFoundException('Character not found');

      sut.catch(exception, mockHost);

      expect(mockResponse.status).toHaveBeenCalledWith(HttpStatus.NOT_FOUND);
      expect(mockResponse.send).toHaveBeenCalledWith(exception.getResponse());
    });
  });
});
