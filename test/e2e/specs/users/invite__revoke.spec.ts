import { cleanUpInvites, DataHelper, RestAPIClient, SecretsManager } from '@automattic/calypso-e2e';
import { expect, skipIfMailosaurLimitReached, tags, test } from '../../lib/pw-base';

test.describe(
	DataHelper.createSuiteTitle( 'Invite: Revoke' ),
	{ tag: [ tags.CALYPSO_PR, tags.CALYPSO_RELEASE, tags.DESKTOP_ONLY ] },
	() => {
		skipIfMailosaurLimitReached();
		const testUser = DataHelper.getNewTestUser( {
			useMailosaur: true,
			usernamePrefix: 'e2eflowtestinginvite',
		} );
		const inboxId = testUser.inboxId;
		const testEmailAddress = testUser.email;
		const role = 'Editor';
		const inviteMessage = `Test invite for role of ${ role }`;
		const credentials = SecretsManager.secrets.testAccounts.defaultUser;

		let acceptInviteLink: string;

		const siteID = credentials.testSites?.primary?.id as number;
		const restAPIClient = new RestAPIClient( credentials );

		// Emails this suite has actually invited. The revoke happens through the UI
		// at the end of the test, so teardown deletes the invite of a run that dies
		// before that step.
		const createdInviteEmails: string[] = [];

		test.beforeAll( async function () {
			// Diagnostic only, no mutation. The People page caps the pending-invites
			// list it renders, so a saturated site can hide a freshly created invite
			// and fail waitForInvitation. Log how many pending invites (from any run)
			// exist at start. The list endpoint returns at most 100 per page, so this
			// is a floor, not an exact count.
			// Never let a diagnostic read fail the suite: swallow and log.
			try {
				const firstPage = await restAPIClient.getInvites( siteID, 100 );
				const pending = firstPage.filter( ( invite ) => invite.is_pending ).length;
				process.stderr.write(
					`[invite__revoke] pending invites on site ${ siteID } at start: ${ pending }${
						firstPage.length >= 100 ? '+ (list truncated at 100)' : ''
					}\n`
				);
			} catch ( error ) {
				process.stderr.write( `[invite__revoke] start diagnostic failed: ${ error }\n` );
			}
		} );

		test.afterAll( async function () {
			await cleanUpInvites( restAPIClient, siteID, createdInviteEmails );
		} );

		test( 'As a site owner, I can revoke a pending invite so that the invitation link becomes invalid', async ( {
			page,
			clientEmail,
			pageIncognito,
			pagePeople,
			accountDefaultUser,
		} ) => {
			await test.step( 'Given I create an invite via REST API', async function () {
				// Track before the call: createInvite can create the invite server-side
				// and still throw (e.g. while parsing the response), so the email must be
				// queued for teardown before the request, not after.
				createdInviteEmails.push( testEmailAddress );
				await restAPIClient.createInvite( siteID, {
					email: [ testEmailAddress ],
					role: role,
					message: inviteMessage,
				} );
			} );

			await test.step( 'When the invite email is received', async function () {
				const message = await clientEmail.getLastMatchingMessage( {
					inboxId: inboxId,
					sentTo: testEmailAddress,
				} );
				const links = await clientEmail.getLinksFromMessage( message );
				acceptInviteLink = links.find( ( link: string ) =>
					link.includes( 'accept-invite' )
				) as string;
				expect( acceptInviteLink ).toBeDefined();
			} );

			await test.step( 'And I log in as the site owner', async function () {
				await accountDefaultUser.authenticate( page );
			} );

			// Navigate by URL, not through the sidebar: the sidebar follows the
			// account's selected site, which has drifted from testSites.primary, so
			// the invite created above would not be listed. Same fix as TESTOPS-193.
			await test.step( 'When I navigate to the pending invites', async function () {
				await page.goto(
					DataHelper.getCalypsoURL(
						`/people/pending-invites/${ credentials.testSites?.primary?.url }`
					)
				);
			} );

			await test.step( 'Then I can see the invite is pending', async function () {
				await pagePeople.waitForInvitation( testEmailAddress );
			} );

			await test.step( 'When I select the invited user', async function () {
				await pagePeople.selectInvitation( testEmailAddress );
			} );

			await test.step( 'And I revoke the invite', async function () {
				await pagePeople.revokeInvite();
			} );

			await test.step( 'Then the invite link is no longer valid', async function () {
				await pageIncognito.goto( acceptInviteLink );
				await expect(
					pageIncognito.getPage().getByText( 'That invite is not valid' )
				).toBeVisible();
			} );
		} );
	}
);
