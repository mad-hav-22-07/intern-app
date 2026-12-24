import { ConditionalCheckFailedException, DynamoDBClient, PutItemCommand, UpdateItemCommand } from '@aws-sdk/client-dynamodb'
import type { PreSignUpTriggerEvent } from 'aws-lambda'
import { indiaDay } from '../api/src/day'

/** The same rule as `STUDENT_EMAIL` in `api/src/auth.ts`. */
const STUDENT_EMAIL = /^[a-z]{2}\d{2}[a-z]\d{3}@smail\.iitm\.ac\.in$/
const PER_HOUR = 5
const HOUR = 3600

const db = new DynamoDBClient()

/** False if the table refused because the condition didn't hold. The check and the write are one step in it. */
async function allowed(write: Promise<unknown>): Promise<boolean> {
  try {
    await write
    return true
  } catch (error) {
    if (error instanceof ConditionalCheckFailedException) return false
    throw error
  }
}

/** Takes a slot nobody has used in the last hour. */
const takeSlot = (slot: string, now: number) =>
  allowed(
    db.send(
      new PutItemCommand({
        TableName: process.env.TABLE,
        Item: { slot: { S: slot }, freeAt: { N: String(now + HOUR) } },
        ConditionExpression: 'attribute_not_exists(slot) OR freeAt <= :now',
        ExpressionAttributeValues: { ':now': { N: String(now) } },
      }),
    ),
  )

/** Takes one of today's places, which everyone shares. */
const takePlace = (now: number) =>
  allowed(
    db.send(
      new UpdateItemCommand({
        TableName: process.env.TABLE,
        Key: { slot: { S: `day#${indiaDay()}` } },
        UpdateExpression: 'ADD places :one SET freeAt = :later',
        ConditionExpression: 'attribute_not_exists(places) OR places < :most',
        ExpressionAttributeValues: {
          ':one': { N: '1' },
          ':later': { N: String(now + 48 * HOUR) },
          ':most': { N: process.env.PER_DAY! },
        },
      }),
    ),
  )

/** Cognito asks this before it creates an account. An error refuses the sign-up, and its text goes to the site. */
export async function handler(event: PreSignUpTriggerEvent): Promise<PreSignUpTriggerEvent> {
  const email = event.request.userAttributes.email ?? ''
  if (!STUDENT_EMAIL.test(email)) throw new Error('Accounts are limited to roll-number @smail.iitm.ac.in addresses.')

  const now = Math.floor(Date.now() / 1000)
  let hasSlot = false
  for (let n = 1; n <= PER_HOUR && !hasSlot; n++) hasSlot = await takeSlot(`${email}#${n}`, now)
  if (!hasSlot) throw new Error('Too many codes for this address.')
  // After the address's own limit, so a refused address never uses up a place.
  if (!(await takePlace(now))) throw new Error('No sign-ups left today. Try again tomorrow.')

  // Unchanged, so the student still has to enter the code we email.
  return event
}
