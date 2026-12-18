import { Inject, Injectable } from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { ClientResponse, MailDataRequired, MailService } from '@sendgrid/mail';
import { Observable, from } from 'rxjs';
import sendgridConfig from '../config/sendgrid.config';
import { SENDGRID_MAIL } from './sendgrid.constants';

/**
 * `Omit` collapses a union to its common keys, which would erase the
 * "must supply one of text/html/templateId/content" constraint of
 * {@link MailDataRequired}. Distributing over each branch keeps it.
 */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown
  ? Omit<T, K>
  : never;

/**
 * A SendGrid message as supplied by callers: `from` is optional because
 * {@link SendgridService} fills it in from configuration.
 */
export type SendgridMessage = DistributiveOmit<MailDataRequired, 'from'> & {
  from?: MailDataRequired['from'];
};

@Injectable()
export class SendgridService {
  constructor(
    @Inject(SENDGRID_MAIL) private readonly mailService: MailService,
    @Inject(sendgridConfig.KEY)
    private readonly config: ConfigType<typeof sendgridConfig>,
  ) {}

  /**
   * Sends `data`, defaulting the sender to the configured address unless the
   * caller overrides `from`. Emits the raw SendGrid response, or errors when
   * the API call fails.
   */
  send(data: SendgridMessage): Observable<[ClientResponse, {}]> {
    return from(
      this.mailService.send(
        { ...data, from: data.from ?? this.config.from },
        false,
      ),
    );
  }
}
