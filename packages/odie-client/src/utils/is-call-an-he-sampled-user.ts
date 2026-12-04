const CALL_AN_HE_BOT_EMAIL_DOMAIN = '@automattic.com';
// 15% = 3/20 is sampled for the experiment: the ids that leave 0, 1 or 2 when divided by 20.
const SAMPLE_BUCKETS = 20;
const SAMPLED_BUCKETS = 3;
export const isCallAnHESampledUser = ( user?: { ID?: number; email?: string } ): boolean => {
	if ( ! user || ! user.ID ) {
		return false;
	}

	if ( user.ID % SAMPLE_BUCKETS < SAMPLED_BUCKETS ) {
		return true;
	}

	if ( user.email?.toLowerCase().endsWith( CALL_AN_HE_BOT_EMAIL_DOMAIN ) ) {
		return true;
	}

	return false;
};
