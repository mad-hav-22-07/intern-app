// Runs in CloudFront. Addresses like /forum exist only inside the app, so they all get its one page.
function handler(event) {
  var request = event.request
  if (!request.uri.startsWith('/assets/')) request.uri = '/index.html'
  return request
}
