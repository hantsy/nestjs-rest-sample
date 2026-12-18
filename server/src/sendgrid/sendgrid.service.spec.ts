import { Test, TestingModule } from '@nestjs/testing';
import { MailService } from '@sendgrid/mail';
import { lastValueFrom } from 'rxjs';
import sendgridConfig from '../config/sendgrid.config';
import { SENDGRID_MAIL } from './sendgrid.constants';
import { SendgridService } from './sendgrid.service';

describe('SendgridService', () => {
  let service: SendgridService;
  let mailService: MailService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SendgridService,
        {
          provide: SENDGRID_MAIL,
          useValue: {
            send: vi.fn(),
          },
        },
        {
          provide: sendgridConfig.KEY,
          useValue: { apiKey: 'SG.test', from: 'default@example.com' },
        },
      ],
    }).compile();

    service = module.get<SendgridService>(SendgridService);
    mailService = module.get<MailService>(SENDGRID_MAIL);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  it('MailService should be defined', () => {
    expect(mailService).toBeDefined();
  });

  it('should call MailService.send', async () => {
    const msg = {
      to: 'test@example.com',
      subject: 'Sending with Twilio SendGrid is Fun',
      text: 'and easy to do anywhere, even with Node.js',
      html: '<strong>and easy to do anywhere, even with Node.js</strong>',
    };

    const sendSpy = vi.spyOn(mailService, 'send').mockResolvedValue({} as any);

    await lastValueFrom(service.send(msg));
    expect(sendSpy).toHaveBeenCalledTimes(1);
    expect(sendSpy).toHaveBeenCalledWith(
      { ...msg, from: 'default@example.com' },
      false,
    );
  });

  it('should keep an explicit from over the configured default', async () => {
    const sendSpy = vi.spyOn(mailService, 'send').mockResolvedValue({} as any);

    await lastValueFrom(
      service.send({
        to: 'test@example.com',
        from: 'sender@example.com',
        subject: 'Welcome',
        text: 'text',
        html: '<strong>text</strong>',
      }),
    );

    expect(sendSpy).toHaveBeenCalledWith(
      expect.objectContaining({ from: 'sender@example.com' }),
      false,
    );
  });
});
