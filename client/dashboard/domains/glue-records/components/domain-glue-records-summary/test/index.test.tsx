/**
 * @vitest-environment jsdom
 */
import { screen } from '@testing-library/react';
import DomainGlueRecordsSettingsSummary from '..';
import { render } from '../../../../../test-utils';

const domainName = 'example.com';

function renderSummary() {
	return render( <DomainGlueRecordsSettingsSummary domainName={ domainName } /> );
}

test( 'renders domain glue records summary with correct title and link', async () => {
	renderSummary();

	expect( screen.getByRole( 'link', { name: 'Glue records' } ) ).toHaveAttribute(
		'href',
		`/domains/${ domainName }/glue-records`
	);
} );
