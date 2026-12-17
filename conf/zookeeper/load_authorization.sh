#!/bin/bash
./bin/zkCli.sh create /application
./bin/zkCli.sh create /application/test
./bin/zkCli.sh set /application/test '{
	"keyspace": "test_service",
	"authorization_keyspace": "test_authorization",
	"company": "test_company",
	"authorization_clientIds": [
		"test_service",
		"test_service_user"
	],
	"clientIds": [
		"test_service",
		"test_service_user"
	],
	"account": {
		"uniqueProperties": [ "email" ]
	}
}'