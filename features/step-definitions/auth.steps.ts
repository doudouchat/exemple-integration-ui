import { AfterAll, BeforeAll, Given } from '@cucumber/cucumber';
import axios from 'axios';
import * as cassandra from 'cassandra-driver';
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
        const id = row.getObject(0);
        await client.execute('delete from test_service.account where id = ?', [id]);
    }
    await client.execute('delete from test_service.account_username where username = ? and field = ?', [username, 'email']);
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

    const authorizeResponse = await axios.get('http://localhost:8090/ExempleAuthorization/oauth/authorize',
        {
            headers: { 'x-auth-token': xAuthToken },
            maxRedirects: 0,
            validateStatus: function (status) {
                return status >= 200 && status < 400;
            }
        });

    const location = authorizeResponse.headers['location'];
    console.log(location);
});
