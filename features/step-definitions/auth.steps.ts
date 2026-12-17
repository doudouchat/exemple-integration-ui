import { AfterAll, BeforeAll, Given } from '@cucumber/cucumber';
import axios from 'axios';
import * as cassandra from 'cassandra-driver';
import forge from 'node-forge';
import { AccountContext } from '../step-definitions/account.context';

const client = new cassandra.Client({
    contactPoints: ['127.0.0.1:9042'],
    localDataCenter: 'datacenter1'
});

BeforeAll(() => {
    axios.interceptors.request.use(request => {
        console.log('Starting Request', JSON.stringify(request, null, 2));
        return request;
    });

    axios.interceptors.response.use(response => {
        return response;
    });
})

AfterAll(async () => {
    await client.shutdown();
})

Given('delete username {string}', async (username: string) => {
    await client.execute('delete from test_authorization.login where username = ?', [username]);
    const row = (await client.execute('select id from test_service.account_username where username = ? and field = ?', [username, 'email'])).first();
    if (row) {
        const id = row.id;
        await client.execute('delete from test_service.account where id = ?', [id]);
    }
    await client.execute('delete from test_service.account_username where username = ? and field = ?', [username, 'email']);
});

Given('get authorization to create account', async function (this: AccountContext) {
    const response = await axios.post('http://localhost:8090/ExempleAuthorization/oauth/token',
        new URLSearchParams({ grant_type: 'client_credentials', scope: 'ROLE_APP account:create login:create' }), {
        auth: {
            username: 'test_service',
            password: 'secret_test_service'
        }
    });
    this.access_token = response.data.access_token;
    console.log('get authorization ' + response.status + '  token ' + this.access_token);

});

Given('create authorization username {string}', async function (this: AccountContext, username: string, login: string) {
    await axios.put(`http://localhost:8090/ExempleAuthorization/ws/v1/logins/${username}`,
        JSON.parse(login),
        {
            headers: { 'app': 'test', 'Authorization': 'Bearer ' + this.access_token }
        });
});

Given('get access for username {string} and password {string}', async function (this: AccountContext, username: string, password: string) {
    const loginData = new URLSearchParams();
    loginData.append('username', username);
    loginData.append('password', password);
    const loginResponse = await axios.post('http://localhost:8090/ExempleAuthorization/login',
        loginData,
        {
            headers: { 'app': 'test', 'Authorization': 'Bearer ' + this.access_token },
            maxRedirects: 0,
            validateStatus: function (status) {
                return status >= 200 && status < 400;
            }
        });
    const xAuthToken = loginResponse.headers['x-auth-token'];

    const codeVerifier = crypto.randomUUID();
    const codeChallenge = generateCodeChallenge(codeVerifier);

    const authorizeResponse = await axios.get('http://localhost:8090/ExempleAuthorization/oauth/authorize',
        {
            headers: { 'x-auth-token': xAuthToken },
            params: {
                response_type: 'code',
                client_id: 'test_service_user',
                code_challenge: codeChallenge,
                code_challenge_method: 'S256',
                scope: 'account:read login:read',
                redirect_uri: 'http://localhost:8086/login/oauth2/code/exemple-user'
            },
            maxRedirects: 0,
            validateStatus: function (status) {
                return status >= 200 && status < 400;
            }
        });

    const location = authorizeResponse.headers['location'];
    console.log(location);
    const locationMatcher = /.*code=([a-zA-Z0-9\-_]*)(&state=)?(.*)?/g;
    const matches = locationMatcher.exec(location);
    const code = matches[1];

    const params = {
        grant_type: 'authorization_code',
        code: code,
        code_verifier: codeVerifier,
        client_id: 'test_service_user',
        redirect_uri: 'http://localhost:8086/login/oauth2/code/exemple-user'
    };
    const tokenResponse = await axios.post('http://localhost:8090/ExempleAuthorization/oauth/token',
        new URLSearchParams(params),
        {
            auth: {
                username: 'test_service_user',
                password: 'secret_test_service_user'
            }
        }
    );
    this.access_token = tokenResponse.data.access_token;
    console.log('get authorization ' + tokenResponse.status + '  token ' + this.access_token);
});

function generateCodeChallenge(codeVerifier: string): string {
    const sha256 = forge.md.sha256.create();
    sha256.update(codeVerifier, 'utf8');

    const base64 = forge.util.encode64(sha256.digest().getBytes());

    return base64
        .replaceAll('+', '-')
        .replaceAll('/', '_')
        .replace(/=+$/, '');
}
