import requests


class BankDetails:
    def __init__(self, ifsc_code):
        URL = "https://ifsc.razorpay.com/"
        self.result = requests.get(URL+ifsc_code).json()
        
    def getBankName(self):
        bankName = self.result['BANK']
        return bankName
    
    def getBankContact(self):
        bankContact = self.result['CONTACT']
        return bankContact
        
    def getBankAddress(self):
        bankAddr = self.result['ADDRESS']
        return bankAddr
        
    def getBankBranch(self):
        bankBranch = self.result['BRANCH']
        return bankBranch
        
    def getBankState(self):
        bankState = self.result['STATE']
        return bankState
        
    def getBankCity(self):
        bankCity = self.result['CITY']
        return bankCity
