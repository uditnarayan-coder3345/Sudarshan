import { SNSClient, PublishCommand } from '@aws-sdk/client-sns';

export class SNSPublishError extends Error {
  constructor(message, status = 502) {
    super(message);
    this.name = 'SNSPublishError';
    this.status = status;
  }
}

export const publishSNSMessage = async (phoneNumber, message) => {
  if (!process.env.AWS_REGION) {
    throw new SNSPublishError('AWS_REGION is not configured.', 500);
  }
  if (typeof phoneNumber !== 'string' || !/^\+[1-9]\d{7,14}$/.test(phoneNumber)) {
    throw new SNSPublishError('phoneNumber must use E.164 format, for example +919876543210.', 400);
  }
  if (typeof message !== 'string' || message.trim().length === 0) {
    throw new SNSPublishError('message is required.', 400);
  }
  if (message.length > 480) {
    throw new SNSPublishError('message must be 480 characters or fewer.', 400);
  }

  const client = new SNSClient({ region: process.env.AWS_REGION });
  const response = await client.send(new PublishCommand({
    PhoneNumber: phoneNumber,
    Message: message,
    MessageAttributes: {
      'AWS.SNS.SMS.SMSType': {
        DataType: 'String',
        StringValue: process.env.AWS_SNS_SMS_TYPE || 'Transactional',
      },
    },
  }));

  return { messageId: response.MessageId };
};
