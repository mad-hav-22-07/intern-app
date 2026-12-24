import { ConditionalCheckFailedException, DynamoDBClient, PutItemCommand } from '@aws-sdk/client-dynamodb'
import type { PreSignUpTriggerEvent } from 'aws-lambda'

/** The same rule as `STUDENT_EMAIL` in `api/src/auth.ts`. */
const STUDENT_EMAIL = /^[a-z]{2}\d{2}[a-z]\d{3}@smail\.iitm\.ac\.in$/
const PER_HOUR = 5
const HOUR = 3600

const db = new DynamoDBClient()

/** Takes a slot nobody has used in the last hour. The check and the write are one step in the table. */
async function takeSlot(slot: string, now: number): Promise<boolean> {
  try {
    await db.send(
      new PutItemCommand({
        TableName: process.env.TABLE,
        Item: { slot: { S: slot }, freeAt: { N: String(now + HOUR) } },
        ConditionExpression: 'attribute_not_exists(slot) OR freeAt <= :now',
        ExpressionAttributeValues: { ':now': { N: String(now) } },
      }),
    )
    return true
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) return false
    throw error
  }
}

/** Cognito asks this before it creates an account. An error refuses the sign-up, and its text goes to the site. */
export async function handler(event: PreSignUpTriggerEvent): Promise<PreSignUpTriggerEvent> {
  const email = event.request.userAttributes.email ?? ''
  if (!STUDENT_EMAIL.test(email)) throw new Error('Accounts are limited to roll-number @smail.iitm.ac.in addresses.')

  const now = Math.floor(Date.now() / 1000)
  for (let n = 1; n <= PER_HOUR; n++) {
    // Unchanged, so the student still has to enter the code we email.
    if (await takeSlot(`${email}#${n}`, now)) return event
  }
  throw new Error('Too many codes for this address.')
}
