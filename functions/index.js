/**
 * Push / parent-activity alerts removed — the app no longer uses notifications.
 * Keep this file so Firebase tooling still has an entrypoint; redeploy when ready
 * to clear the old onFamilyWrite function from the project.
 */

const { logger } = require('firebase-functions')

exports._noop = () => {
  logger.info('notification functions removed')
}
