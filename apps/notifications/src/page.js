module.exports = ( { styles, scripts, gitDescribe, rtlDocument = false } ) => `
	<!doctype html>
	<html${ rtlDocument ? ' dir="rtl"' : '' }>
		<head>
			<meta charset="utf-8">
			<meta http-equiv="X-UA-Compatible" content="IE=9">
			<title>Notifications</title>
			<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
			<meta name="mobile-web-app-capable" content="yes">
			<meta name="git-describe" content="${ gitDescribe }">
			${ styles }
		</head>
		<body class="wpnc">
			<div class="wpnc__main"></div>
			<script charset="UTF-8" src="https://stats.wp.com/w.js?71"></script>
			${ scripts }
		</body>
	</html>
`;
