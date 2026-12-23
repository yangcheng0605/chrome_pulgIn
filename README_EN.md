##  NXLINK Chrome Extension

#### Overview
NXLink Extension is a variant of the NXLink contact center service. With NXLink Extension, you can develop your own NXLink integrations. These integrations support various interaction types and features, such as click-to-dial, call termination, and more.

#### User Interface
You can access menus and change status and calls from the Google extension.  The menu allows you to quickly perform common tasks, such as answering calls, making calls, or changing settings.

![p1](https://www.nxcloud.com/images/p1.png)

#### Supported Interaction Types

Answering Calls - Agents can answer calls from the client, just like any other interaction.
Outbound Dialing - Agents can make outbound calls directly or using click-to-dial to dial external phone numbers.
Call History - Agents can access the history of all past calls.

#### Supported CRM Functionality

Click-to-Dial - Agents can initiate calls by clicking on a phone number or using a call initiation icon after configuration.
Interaction Logs - Agents can query detailed interaction logs for all agents.

#### Developer

#### 1. Search for [NXLink] in the Google Chrome Web Store

#### 2. Initial Configuration Parameters and Phone Registration

| Field        | Type   | Description                                                 |
| ----------- | ------ | ------------------------------------------------------------ |
| email       | string | Account (email)                                              |
| password    | string | Password                                                     |
| service     | string | 1: APAC environment, 2: AMER environment   *If this field is not provided, it defaults to APAC environment     |
| loginMethod | number | 0: Regular agent login (parameter login), 1: Google SSO login (in this login method, email and password are not required, it will redirect to SSO login page by default). *If this field is not provided, it will default to redirecting to the account password login page. |

```js
// loginMethod: 0, Regular agent login
const message =  {
    type: 'login',
    message: {
        type: 'init',
        content: {
            email: email,
            password: password,
            service: 1,
            loginMethod: 0
        },
    },
}
// loginMethod: 1, Google SSO login message protocol
const message =  {
    type: 'login',
    message: {
        type: 'init',
        content: {
            loginMethod: 1
        },
    },
}
window.postMessage(message, '*');
```

#### 3. Page Callbacks

```js
window.postMessage(data, '*');
```

1. ##### Account Login Success Message Protocol

   When the login account has an agent, the following fields will be returned. No fields will be returned if there is no agent.

   | Field    | Type   | Description    |
   | ------- | ------ | -------------- |
   | email   | string | Login account  |
   | sipNum  | string | Phone number   |
   | groupNo | string | Agent group ID |

   ```js
   // Callback message protocol
   event.data:{
       type: 'login',
       content: {
         email: '',
         sipNum: '',
         groupNo: ''    
       }
   }
   ```

2. ##### Check if Login Account Has an Agent

   | Code (number) | Description                               |
   | -------------- | ---------------------------------------- |
   | 1              | Account has an agent                     |
   | 2              | Account has no agent or agent status is closed |

   ```js
   // Callback message protocol
   event.data:{
       type: 'agentExists',
       content: {
         code: 1
       }
   }
   ```

3. ##### Phone Status and Callback Messages

   | Code (number) | Agent Phone Status |
   | -------------- | ------------------ |
   | 0              | Outbound ringing   |
   | 1              | Inbound ringing    |
   | 2              | In call            |
   | 3              | Phone disconnected |
   | 4              | Phone registered successfully |
   | 5              | Call ended         |
   | 6              | Account not logged in |
   | -1             | Phone registration failed |

   When the phone status is outbound ringing (0), inbound ringing (1), in call (2), or call ended (5), the following fields will be returned:

   | Field                   | Type         | Description                                       |
   | ---------------------- | ------------ | ------------------------------------------------- |
   | callId                 | string       | Call ID                                           |
   | direction              | number       | Call scenario: 0: inbound, 1: outbound, 2: auto-dial to agent |
   | caller                 | string       | Caller number                                     |
   | callee                 | string       | Called number                                     |
   | orderId                | string       | Custom ID returned by user, string, 32 characters |
   | params                 | json string  | Custom fields for outbound calls, supports json string |
   | callStartTimestamp     | number(ms)   | Timestamp generated when initiating/receiving call |
   | callConnectedTimestamp | number(ms)   | Timestamp generated when answering call           |
   | callHangUpTimestamp    | number(ms)   | Timestamp generated after hanging up              |
   | other                  | json string  | Custom fields for inbound calls                   |

   ```js
   // Callback message protocol
   event.data:{
       type: 'dialStatus',
       content: {
         code: 0,
         callId: '',
         orderId: '',
         direction: 1,
         caller: '',
         callee: '',
         params: '',
         callStartTimestamp: '',
         callConnectedTimestamp: '',
         callHangUpTimestamp: ''
       }
   }
   ```

   ###### Call End Reason Mapping

   | Code | Call End Reason                    |
   | ---- | ---------------------------------- |
   | 810  | Phone account has insufficient balance |
   | 811  | Country not allowed for calls      |
   | 812  | Incorrect number                   |
   | 813  | Login information expired, please login again |
   | 814  | Call failed (blacklisted number)   |
   | 815  | Call failed (call limit reached)   |
   | 816  | Current number cannot be used      |
   | 800  | Network error                      |
   | 801  | Network error                      |
   | 817  | Daily call limit reached           |
   | 819  | DID number call failed             |

4. ##### Agent Status

   | code (number) | Description                                                  |
   | -------------- | ------------------------------------------------------------ |
   | 1              | Working - Available, can receive and make calls              |
   | 2              | Working - Busy (returns this code during call initiation/receiving, in call, or wrap-up), can only make calls |
   | 3              | Break - Meeting, can only make calls                         |
   | 4              | Break - Lunch, can only make calls                           |
   | 5              | Break - Restroom, can only make calls                        |
   | 6              | Break - Sleep, can only make calls                           |
   | 7              | Break - Other, can only make calls                           |

   ```js
   // Callback message protocol
   event.data:{
       type: 'agentStatus',
       content: {
         code: 1
       }
   }
   ```

5. ##### Logout Message Protocol

   ```js
   // Callback message protocol
   event.data:{
       type: 'logout'
   }
   ```

6. ##### Token Invalid Message Protocol

   ```js
   // Callback message protocol
   event.data:{
       type: 'tokenInvalid'
   }
   ```

#### 4. Initiate Call Message Protocol

| Field        | Type       | Description                                             |
| ----------- | ---------- | ------------------------------------------------------- |
| caller      | string(32) | Caller number, if empty will use random number for outbound |
| callee      | string(32) | Called number, must include country code, e.g. for Hong Kong: 852******* |
| countryCode | string     | Called country code                                     |
| orderId     | string(32) | Custom orderId, optional                                |
| params      | string     | Custom fields, optional                                 |

```js
const message = {
    type: 'callOut',
    message: {
        type: 'callOut',
        content: {
            caller: '',
            callee: "8524444",
            countryCode: "852",
            orderId: "66493f1afaa3",
            params: ""
        },
    }
}
window.postMessage(message, '*');
```

#### 5. Initiate Call End

This message provides functionality to end the current call.

| Field       | Type   | Description                                                     |
| ---------- | ------ | -------------------------------------------------------------- |
| type       | string | Message type - Initiate call end                               |
| callId     | string | Call ID from the dialStatus message callback                   |
| hangupType | number | End call type, 1: normal end, 2: satisfaction survey end (requires satisfaction survey configuration) |

```js
const message = {
    type: 'hangupConfig',
    content: {
        callId: "",
        hangupType: 1
    }
}
window.postMessage(message, '*');
```
