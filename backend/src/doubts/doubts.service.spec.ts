import { Test, TestingModule } from '@nestjs/testing';
import { DoubtsService } from './doubts.service';
import { GamificationService } from '../gamification/gamification.service';

describe('DoubtsService', () => {
  let service: DoubtsService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DoubtsService,
        {
          provide: 'PG_POOL',
          useValue: {
            query: jest.fn(),
          },
        },
        {
          provide: GamificationService,
          useValue: {
            awardXP: jest.fn(),
          },
        },
      ],
    }).compile();

    service = module.get<DoubtsService>(DoubtsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
