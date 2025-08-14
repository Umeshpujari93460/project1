# -*- coding: utf-8 -*-
from odoo import api, fields, models, _, tools
import logging
import datetime
import urllib.parse
import secrets
import string
from .config import EmailConfig
import base64
import pytz
import traceback
import json
import io
from io import BytesIO
import xlsxwriter
import xlrd
import pdfkit
from odoo.tools import human_size
from odoo.tools.pdf import merge_pdf
import platform
import os
from .bank_ifsc import BankDetails
from ast import literal_eval
import re
from datetime import date
from zipfile import ZipFile
import itertools

# from operator import itemgetter

_logger = logging.getLogger(__name__)

PROFILE_STATUS = [('Initiated', 'Initiated'), ('Submitted', 'Submitted'), ('Approved', 'Approved'), ('Relieved', 'Relieved'), ("Terminated", "Terminated")]
SALUTATION = [("Mr", "Mr"), ("Ms", "Ms"), ("Mrs", "Mrs"), ("Miss", "Miss")]
GENDER = [('Male', 'Male'), ('Female', 'Female'), ('Others', 'Others')]
NATURE_OF_LOCATION = [('Rented', 'Rented'), ('Own', 'Own'), ('Others', 'Others')]
EMPLOYEE_STATUS = [('Initiated', 'Initiated'), ('Submitted', 'Submitted'), ('Assigned', 'Assigned'), ('Inprogress', 'Inprogress'), ('Completed', 'Completed')]
MARITAL_STATUS = [('Single', 'Single'), ('Married', 'Married'), ('Widowed', 'Widowed'), ('Cohabitant', 'Legal Cohabitant'), ('Divorced', 'Divorced')]
RELATIONSHIP = [('Father', 'Father'), ('Mother', 'Mother'), ('Guardian', 'Guardian'), ('Spouse', 'Spouse'), ('Son', 'Son'), ('Daughter', 'Daughter')]
EDUCATION_TYPE = [('Higher', 'Higher'), ('Secondary', 'Secondary'), ('Diploma', 'Diploma'), ('Graduation', 'Graduation'), ('Post Graduation', 'Post Graduation')]
BLOOD_GROUP = [('O positive (O+)', 'O positive (O+)'), ('O negative (O-)', 'O negative (O-)'), ('A positive (A+)', 'A positive (A+)'), ('A negative (A-)', 'A negative (A-)'), ('B positive (B+)', ' B positive (B+)'), ('B negative (B-)', 'B negative (B-)'), ('AB positive (AB+)', 'AB positive (AB+)'), ('AB negative (AB-)', 'AB negative (AB-)')]
DOCUMENT_TYPES = [('Aadhaar', 'Aadhaar'), ('PAN', 'PAN'), ('EPFO', 'EPFO'), ('Driving License', 'Driving License'), ('Passport', 'Passport'), ('Current Address Proof Document', 'Current Address Proof Document')]


# EXIT_CHECKLIST_STATUS = [('Not Completed', 'Not Completed'), ('Completed', 'Completed')]


class employee_profile(models.Model):
    _name = 'employee.profile'
    _description = "Employee Profile"
    _order = 'create_date desc'
    _rec_name = 'name'

    employee_internal_id = fields.Char('Employee Internal ID')
    salutation = fields.Selection(SALUTATION, "Salutation", default="Mr")
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    first_name = fields.Char('First Name', required=True)
    middle_name = fields.Char('Middle Name')
    last_name = fields.Char('Last Name')
    name = fields.Char('Complete Name', compute='_compute_complete_name', store=False)
    name_as_per_pan = fields.Char('Name as per PAN')
    image = fields.Image("Image", max_width=1920, max_height=1920)
    image_name = fields.Char("Image Filename")
    email = fields.Char('Email', required=True)
    personal_email = fields.Char("Personal Email")
    mobile = fields.Char('Mobile Number')
    alternate_mobile = fields.Char('Alternate Mobile Number')
    mobile_country_code = fields.Char('Mobile Country Code')
    alternate_mobile_country_code = fields.Char('Alternate Mobile Country Code')
    gender = fields.Selection(GENDER, "Gender", index=True)
    date_of_birth = fields.Date('Date Of Birth as per records')
    actual_date_of_birth = fields.Date('Actual Date Of Birth')
    date_of_joining = fields.Date("Date Of Joining")
    age = fields.Integer("Age")
    designation = fields.Char("Designation")  # Job Title
    marital_status = fields.Selection(MARITAL_STATUS, "Marital Status", index=True)
    blood_group = fields.Selection(BLOOD_GROUP, "Blood Group", index=True)
    # nationality = fields.Char("Employee Nationality")
    nationality_id = fields.Many2one("res.nationality", "Nationality", ondelete='restrict', index=True)
    universal_account_number = fields.Char("Universal Account Number")
    pf_account_number = fields.Char("PF Account Number")
    current_address_street = fields.Char("Current Address Street")
    current_address_street2 = fields.Char("Current Address Street 2")
    # current_address_landmark = fields.Char("Current Address Landmark", index=True)
    current_address_city = fields.Char("Current Address City")
    current_address_state_id = fields.Many2one("res.country.state", "Current Address State", ondelete='restrict')
    current_address_country_id = fields.Many2one("res.country", "Current Address Country", ondelete='restrict')
    current_address_zipcode = fields.Char("Current Address Zipcode")
    # current_address_phone = fields.Char("Current Address Phone")
    # current_nature_of_location = fields.Selection(NATURE_OF_LOCATION, "Current Nature Of Location")
    # current_nature_of_location_other = fields.Char("Current Nature Of Location (Others)")
    # current_duration_of_stay_from = fields.Date("Current Duration Of Stay From Date")
    # current_duration_of_stay_to = fields.Date("Current Duration Of Stay To Date")
    permanent_address_street = fields.Char("Permanent Address Street")
    permanent_address_street2 = fields.Char("Permanent Address Street 2")
    # permanent_address_landmark = fields.Char("Permanent Address Landmark")
    permanent_address_city = fields.Char("Permanent Address City", index=True)
    permanent_address_state_id = fields.Many2one("res.country.state", "Permanent Address State", ondelete='restrict')
    permanent_address_country_id = fields.Many2one("res.country", "Permanent Address Country", ondelete='restrict')
    permanent_address_zipcode = fields.Char("Permanent Address Zipcode")
    # permanent_address_phone = fields.Char("Permanent Address Phone")
    # permanent_nature_of_location = fields.Selection(NATURE_OF_LOCATION, "Permanent Nature Of Location")
    # permanent_nature_of_location_other = fields.Char("Permanent Nature Of Location (Others)")
    # permanent_duration_of_stay_from = fields.Date("Permanent Duration Of Stay From Date")
    # permanent_duration_of_stay_to = fields.Date("Permanent Duration Of Stay To Date")
    is_addresses_same = fields.Boolean("Is Permanent Address Same As Current Address", default=False)
    linkedin_profile = fields.Char("Linkedin Profile")
    manager_id = fields.Many2one('employee.profile', 'Manager')  # ,  domain="['|', ('company_id', '=', False), ('company_id', '=', company_id)]"

    ifsc_code = fields.Char("IFSC Code")
    bank_name = fields.Char("Bank Name", index=True)
    branch_name = fields.Char("Bank Branch Name")
    branch_address = fields.Char("Bank Branch Address")
    branch_state = fields.Char("Bank Branch State")
    branch_country = fields.Char("Bank Branch Country")
    branch_city = fields.Char("Bank Branch City")
    branch_zipcode = fields.Char("Bank Branch Zipcode")
    bank_account_number = fields.Char("Bank Account Number")
    name_as_per_bank_records = fields.Char("Name of Account Holder as per Bank Records")
    bank_account_type = fields.Char("Bank Account Type")

    is_active = fields.Boolean('Active', default=True)
    user_id = fields.Many2one('res.users', "User", ondelete='restrict')
    user_partner_id = fields.Many2one(related='user_id.partner_id', string="User's partner")
    initiated_datetime = fields.Datetime(string='Initiated Datetime')

    insurance_policy_number = fields.Char("Insurance Policy Number")

    is_fresher = fields.Boolean("Is Fresher", default=False)
    is_family_insured = fields.Boolean("Is Family Insured", default=False)
    permanent_account_number = fields.Char("Permanent Account Number")

    status = fields.Selection(PROFILE_STATUS, "Status", default="Initiated")

    signed_offer_letter = fields.Binary("Signed Offer Letter File")
    signed_offer_letter_name = fields.Char("Signed Offer Letter File Name")

    work_location = fields.Char("Work Location")
    employee_type_id = fields.Many2one("employee.type", "Employee Type", ondelete='restrict')

    relieving_date = fields.Date("Relieving Date")
    resigning_date = fields.Date("Resigning Date")

    terminated_date = fields.Date("Terminated Date")
    terminated_reason = fields.Text("Terminated Reason")

    employee_audit_trail_id = fields.One2many("employee.audit.trail", "employee_id", "Employee Audit Trail Details")
    employee_family_members_id = fields.One2many("employee.family.details", "employee_id", "Employee Family Members Details")
    employee_identity_information_id = fields.One2many("employee.identity.information", "employee_id", "Employee Identity Details")
    employee_employment_id = fields.One2many("employee.employment.details", "employee_id", "Employee Employment Details")
    employee_education_id = fields.One2many("employee.education.details", "employee_id", "Employee Education Details")
    employee_supporting_document_id = fields.One2many("employee.supporting.documents", "employee_id", "Employee Supporting Document Details")
    employee_insurance_document_id = fields.One2many("employee.insurance.card.data", "employee_id", "Employee Insurance Document Details")
    # employee_salary_structure_id = fields.One2many("employee.salary.structure","employee_id","Employee Salary Structure")

    employee_increment_letter_data_id = fields.One2many("employee.increment.letter.data", "employee_id", "Employee Increment Letter")
    # checklist_status = fields.Selection(EXIT_CHECKLIST_STATUS, "Checklist Status", default='Not Completed')
    # checklist_completed_datetime = fields.Datetime("Checklist Completed Datetime")

    _sql_constraints = [('email_uniq', 'unique (email)', "The Email must be unique, this one is already assigned to another employee."), ]

    def name_get(self):
        result = []
        for record in self:
            name = record.name +" ("+ record.employee_internal_id+")" if record.employee_internal_id else record.name
            result.append((record.id, name))
        return result

    def _name_search(self, name, args=None, operator="ilike", limit=100):
        args = args or []
        domain = []
        if name:
            domain = ['|', ('first_name', operator, name), '|', ('last_name', operator, name), ('employee_internal_id', operator, name)]
        return self._search(domain + args, limit=limit)

    @api.depends('first_name', 'middle_name', 'last_name')
    def _compute_complete_name(self):
        for employee in self:
            name = ''
            if employee.first_name:
                name = (name + ' ' + employee.first_name) if name else employee.first_name
            if employee.middle_name:
                name = (name + ' ' + employee.middle_name) if name else employee.middle_name
            if employee.last_name:
                name = (name + ' ' + employee.last_name) if name else employee.last_name
            employee.name = name

    def calculate_age(self, dob):
        today = date.today()
        return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))

    @api.model
    def deactivate_employee_data(self, data):
        for id in data:
            self.env['employee.profile'].browse(id).write({'is_active': False})
        return True

    @api.model
    def generate_employee_insurance_data(self, emp_ids):
        # preview_data = {}
        employee_filter_query = ''
        if len(emp_ids) == 1:
            employee_filter_query += ' AND ep.id = {0}'.format(emp_ids[0])
        else:
            employee_filter_query += ' AND ep.id in {0}'.format(tuple(emp_ids))
        cr = self._cr
        sheet_name = "Employee Insurance Data"
        file_data = BytesIO()
        wbk = xlsxwriter.Workbook(file_data)
        sheet1 = wbk.add_worksheet(sheet_name)
        sheet1.show_grid = False

        headers_style_dict_center = {'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        normal_dict = {'text_wrap': True, 'valign': 'vleft', 'border': 1}
        hightlight_dict = {'text_wrap': True, 'valign': 'vleft', 'border': 1, 'bg_color': '#FFFF00'}
        number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1}

        header_format = wbk.add_format(headers_style_dict_center)
        normal_style = wbk.add_format(normal_dict)
        hightlight_style = wbk.add_format(hightlight_dict)
        number_style = wbk.add_format(number_dict)

        number_style.num_format = '##,##,##,##,##,###0.00'

        sheet1.set_column(0, 0, 25)
        # sheet1.set_column(1, 1, 20)
        # sheet1.set_column(2, 2, 20)
        sheet1.set_column(3, 3, 20)
        sheet1.set_column(4, 4, 20)
        sheet1.set_column(5, 5, 20)
        sheet1.set_column(7, 24, 20)

        sheet1.write(0, 0, "MEMBERID / EMPID", header_format)
        sheet1.write(0, 1, "UHID", header_format)
        sheet1.write(0, 2, "GRADE", header_format)
        sheet1.write(0, 3, "DOJ", header_format)
        sheet1.write(0, 4, "INSURED NAME", header_format)
        sheet1.write(0, 5, "ADDRESS 1", header_format)
        sheet1.write(0, 6, "ADDRESS 2", header_format)
        sheet1.write(0, 7, "CITY", header_format)
        sheet1.write(0, 8, "STATE", header_format)
        sheet1.write(0, 9, "PINCODE", header_format)
        sheet1.write(0, 10, "AGE", header_format)
        sheet1.write(0, 11, "DOB", header_format)
        sheet1.write(0, 12, "RELATION SHIP", header_format)
        sheet1.write(0, 13, "GENDER", header_format)
        sheet1.write(0, 14, "DOC", header_format)
        sheet1.write(0, 15, "DOE", header_format)
        sheet1.write(0, 16, "SUM INSURED", header_format)
        sheet1.write(0, 17, "PROPOSER NAME", header_format)
        sheet1.write(0, 18, "DOS", header_format)
        sheet1.write(0, 19, "MOBILE NO", header_format)
        sheet1.write(0, 20, "EMAIL ID", header_format)
        sheet1.write(0, 21, "FATHER/HUSBAND NAME", header_format)
        sheet1.write(0, 22, "REMARKS", header_format)
        sheet1.write(0, 23, "FLAG STATUS", header_format)
        sheet1.write(0, 24, "EXCEPTIONS", header_format)
        s3 = 1
        cr.execute("""SELECT * FROM (
            SELECT ep.employee_internal_id as employee_id, '' as uhid, '' as grade, 
            COALESCE(to_char(timezone('{0}', ep.date_of_joining), 'DD-Mon-YYYY'), '') as date_of_joining,
            CONCAT_WS(' ', nullif(trim(ep.first_name), ''), nullif(trim(ep.middle_name), ''), nullif(trim(ep.last_name), '')) as insured_name,
            CONCAT_WS(' ', rp.street, rp.street2, rp.city, rcs.name, rcc.name, rp.zip) address1, '' as address2, rp.city, rcs.name, rp.zip, EXTRACT(YEAR FROM AGE(ep.date_of_birth))::text age,
            COALESCE(to_char(timezone('{0}', ep.date_of_birth), 'DD-Mon-YYYY'), '') as date_of_birth,
            'SELF' as relationship, ep.gender, '' as doc, '' as doe, '' as sum_insured, '' as proposer_name,
            COALESCE(to_char(timezone('{0}', ep.relieving_date), 'DD-Mon-YYYY'), '') as dos,
            ep.mobile, ep.email, '' father_husband_name, '' as remarks, '' as flag_status, '' as exceptions, NULLIF(ep.insurance_policy_number, '')
            FROM employee_profile ep
            LEFT JOIN res_company rc ON rc.id = ep.company_id
            LEFT JOIN res_partner rp ON rp.id = rc.partner_id
            LEFT JOIN res_country_state rcs ON rcs.id = rp.state_id
            LEFT JOIN res_country rcc ON rcc.id = rp.country_id
            WHERE rc.id = {1} {2}
            
            UNION ALL
            
            SELECT ep.employee_internal_id as employee_id, '' as uhid, '' as grade, 
            COALESCE(to_char(timezone('{0}', ep.date_of_joining), 'DD-Mon-YYYY'), '') as date_of_joining,
            CONCAT_WS(' ', nullif(trim(efd.first_name), ''), nullif(trim(efd.last_name), '')) as insured_name,
            CONCAT_WS(' ', rp.street, rp.street2, rp.city, rcs.name, rcc.name, rp.zip) address1, '' as address2, rp.city, rcs.name, rp.zip, 
            EXTRACT(YEAR FROM AGE(efd.date_of_birth))::text age,
            COALESCE(to_char(timezone('{0}', efd.date_of_birth), 'DD-Mon-YYYY'), '') as date_of_birth,
            efd.relationship, CASE WHEN ep.gender = 'Male' AND efd.relationship = 'Spouse' THEN 'Female'
            WHEN ep.gender = 'Female' AND efd.relationship = 'Spouse' THEN 'Male'
            WHEN efd.relationship = 'Daughter' THEN 'Female'
            WHEN efd.relationship = 'Son' THEN 'Male' END, '' as doc, '' as doe, '' as sum_insured, '' as proposer_name,
            COALESCE(to_char(timezone('{0}', ep.relieving_date), 'DD-Mon-YYYY'), '') as dos,
            ep.mobile, ep.email, '' father_husband_name, '' as remarks, '' as flag_status, '' as exceptions, NULLIF(ep.insurance_policy_number, '')
            FROM employee_profile ep
            LEFT JOIN res_company rc ON rc.id = ep.company_id
            LEFT JOIN res_partner rp ON rp.id = rc.partner_id
            LEFT JOIN res_country_state rcs ON rcs.id = rp.state_id
            LEFT JOIN res_country rcc ON rcc.id = rp.country_id
            JOIN employee_family_details efd ON efd.employee_id = ep.id AND efd.relationship in ('Spouse', 'Son', 'Daughter')
            WHERE ep.is_family_insured = true AND rc.id = {1} {2}
            )t
            ORDER BY 1, 
            CASE WHEN relationship = 'SELF' THEN 1 WHEN relationship = 'Spouse' THEN 2 WHEN relationship = 'Son' THEN 3 WHEN relationship = 'Daughter' THEN 4 END
            """.format(self.env.user.tz, self.env.user.company_id.id, employee_filter_query))
        insurance_data = cr.fetchall()
        for data in insurance_data:
            text_normal_style = hightlight_style
            if not data[25]:
                text_normal_style = normal_style
            sheet1.write(s3, 0, data[0], text_normal_style)
            sheet1.write(s3, 1, data[1], text_normal_style)
            sheet1.write(s3, 2, data[2], text_normal_style)
            sheet1.write(s3, 3, data[3], text_normal_style)
            sheet1.write(s3, 4, data[4], text_normal_style)
            sheet1.write(s3, 5, data[5], text_normal_style)
            sheet1.write(s3, 6, data[6], text_normal_style)
            sheet1.write(s3, 7, data[7], text_normal_style)
            sheet1.write(s3, 8, data[8], text_normal_style)
            sheet1.write(s3, 9, data[9], text_normal_style)
            sheet1.write(s3, 10, data[10], text_normal_style)
            sheet1.write(s3, 11, data[11], text_normal_style)
            sheet1.write(s3, 12, data[12], text_normal_style)
            sheet1.write(s3, 13, data[13], text_normal_style)
            sheet1.write(s3, 14, data[14], text_normal_style)
            sheet1.write(s3, 15, data[15], text_normal_style)
            sheet1.write(s3, 16, data[16], text_normal_style)
            sheet1.write(s3, 17, data[17], text_normal_style)
            sheet1.write(s3, 18, data[18], text_normal_style)
            sheet1.write(s3, 19, data[19], text_normal_style)
            sheet1.write(s3, 20, data[20], text_normal_style)
            sheet1.write(s3, 21, data[21], text_normal_style)
            sheet1.write(s3, 22, data[22], text_normal_style)
            sheet1.write(s3, 23, data[23], text_normal_style)
            sheet1.write(s3, 24, data[24], text_normal_style)
            s3 = s3+1
        wbk.close()
        out = base64.encodestring(file_data.getvalue())
        AttachId = self.env['attachment.data'].create({'file_data': out, 'model': 'employee.insurance.export.data'})
        return {'filecontent': AttachId.id, 'filename': "Employee Insurance Data.xlsx"}

    @api.model
    def generate_id_employee_data(self, data):
        pdf_list = []
        # employee_full_name = ''
        empObj = None
        mail_corres_obj = self.env['employee.mail.correspondence']
        context = dict(self.env.context)
        for id in data:
            empObj = self.env['employee.profile'].browse(id)
            dataObj = {}
            employeeIdTemplate = self.env['email.template'].search([('name', '=', 'Employee ID Card')])
            if employeeIdTemplate:
                email_body = employeeIdTemplate.email_body
                employeeIdTemplateName = employeeIdTemplate.name
                dataObj.update({'empObj': empObj})
                email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, employeeIdTemplateName)
                email_body = "<meta charset='UTF-8'/><div style='font-family: Calibri !important;'>" + email_body + "</div>"
                email_body = email_body.replace("&nbsp;", ' ')
            else:
                logging.error('Configure Email Template name as - "Employee ID Card"')
                email_body = ''
            specific_paperformat_args = {'page-size': 'Letter', 'data-report-margin-top': '0.75in', 'data-report-margin-right': '2in', 'data-report-margin-bottom': '0.75in', 'data-report-margin-left': '2in', 'encoding': "UTF-8", 'no-outline': None}
            pdf_content = self.env['ir.actions.report']._run_wkhtmltopdf([email_body.encode()], landscape=context.get('landscape'), specific_paperformat_args=specific_paperformat_args, set_viewport_size=context.get('set_viewport_size'), )
            pdf_list.append(pdf_content)
        merged_pdfs = merge_pdf(pdf_list)
        if empObj.middle_name and empObj.last_name:
            employee_full_name = empObj.first_name + '_' + empObj.middle_name + '_' + empObj.last_name
        elif empObj.last_name:
            employee_full_name = empObj.first_name + '_' + empObj.last_name
        else:
            employee_full_name = empObj.first_name
        if len(data) > 1:
            return {'filecontent': base64.b64encode(merged_pdfs), 'filename': "Employee ID Cards.pdf"}
        else:
            return {'filecontent': base64.b64encode(merged_pdfs), 'filename': employee_full_name + ".pdf"}

    @api.model
    def approve_employee_data(self, data):
        for id in data:
            self.env['employee.profile'].browse(id).write({'status': 'Approved'})
        return True

    @api.model
    def get_email_menu_data(self):
        cr = self._cr
        cr.execute(""" SELECT 
        CONCAT('#menu_id=',(SELECT id::text FROM ir_ui_menu WHERE name = 'Emails' AND parent_id = (SELECT id FROM ir_ui_menu WHERE name = 'Email')),'&amp;action=',(SELECT id::text FROM ir_actions WHERE name = 'Emails')),
        (SELECT id::text FROM ir_ui_menu WHERE name = 'Emails' AND parent_id = (SELECT id FROM ir_ui_menu WHERE name = 'Email')) menu,
        (SELECT id::text FROM ir_actions WHERE name = 'Emails') action_id;""")
        menu_details = cr.fetchall()
        menu_details = menu_details[0] if menu_details else []
        return menu_details

    @api.model
    def create(self, vals):
        """
        """
        cr = self.env.cr
        context = dict(self.env.context)
        uid = self.env.user.id
        xploria_mail_password = None
        candidate_id = None
        if 'actual_date_of_birth' in vals:
            if not vals['actual_date_of_birth']:
                vals.pop('actual_date_of_birth')
        if 'date_of_birth' in vals:
            if not vals['date_of_birth']:
                vals.pop('date_of_birth')
        if 'date_of_joining' in vals:
            if not vals['date_of_joining']:
                vals.pop('date_of_joining')
        if 'xploria_mail_password' in vals:
            xploria_mail_password = vals['xploria_mail_password']
            vals.pop('xploria_mail_password')
        if 'mobile_country_code' not in vals:
            vals['mobile_country_code'] = "+91"
        if 'date_of_birth' in vals:
            if 'age' not in vals:
                vals['age'] = self.calculate_age(datetime.datetime.strptime(vals['date_of_birth'], '%Y-%m-%d'))
        last_modified_datetime = datetime.datetime.utcnow()
        vals['initiated_datetime'] = datetime.datetime.utcnow()
        if 'is_candidate' in vals and vals['is_candidate']:
            if 'candidate_id' in vals and vals['candidate_id']:
                candidate_id = vals['candidate_id']
            vals.pop('candidate_id')
            vals.pop('is_candidate')

        if 'employee_internal_id' not in vals:
            # vals['employee_internal_id'] = self.env['ir.sequence'].next_by_code('employee.profile.sequence')
            is_default_sequence = True
            if 'employee_type_id' in vals and vals['employee_type_id']:
                employee_type_obj = self.env['employee.type'].search_read([('id', '=', vals['employee_type_id'])], fields=['name'])
                employee_type = employee_type_obj[0]['name'] if employee_type_obj else None
                if str(employee_type).strip() == 'External Consultant':
                    seqObj = self.env['ir.sequence'].search([('code', '=', str(self.env.user.company_id.name) + '-' + str(self.env.user.company_id.alias_name))])
                    if seqObj:
                        is_default_sequence = False
                        # seqObj.write({'prefix':'T'+str(self.env.user.company_id.alias_name)})
                        vals['employee_internal_id'] = 'T' + str(self.env['ir.sequence'].next_by_code('%s-%s' % (self.env.user.company_id.name, self.env.user.company_id.alias_name)))  # seqObj.write({'prefix':str(self.env.user.company_id.alias_name)})
                    else:
                        seq_vals = {'name': 'Employee Profile Sequence for %s' % (self.env.user.company_id.name), 'code': '%s-%s' % (self.env.user.company_id.name, self.env.user.company_id.alias_name), 'implementation': 'standard', 'prefix': '{0}'.format(self.env.user.company_id.alias_name), 'padding': 4,  # 'use_date_range': True,
                                    'company_id': self.env.user.company_id.id}
                        self.env['ir.sequence'].create(seq_vals)
            if is_default_sequence:
                seqObj = self.env['ir.sequence'].search([('code', '=', str(self.env.user.company_id.name) + '-' + str(self.env.user.company_id.alias_name))])
                if seqObj:
                    vals['employee_internal_id'] = self.env['ir.sequence'].next_by_code('%s-%s' % (self.env.user.company_id.name, self.env.user.company_id.alias_name))
                else:
                    seq_vals = {'name': 'Employee Profile Sequence for %s' % (self.env.user.company_id.name), 'code': '%s-%s' % (self.env.user.company_id.name, self.env.user.company_id.alias_name), 'implementation': 'standard', 'prefix': '{0}'.format(self.env.user.company_id.alias_name), 'padding': 4,  # 'use_date_range': True,
                                'company_id': self.env.user.company_id.id}
                    self.env['ir.sequence'].create(seq_vals)
                    vals['employee_internal_id'] = self.env['ir.sequence'].next_by_code('%s-%s' % (self.env.user.company_id.name, self.env.user.company_id.alias_name))
        try:
            if 'ifsc_code' in vals:
                bank = BankDetails(vals['ifsc_code'])
                if 'bank_name' not in vals:
                    vals['bank_name'] = bank.getBankName()
                if 'branch_name' not in vals:
                    vals['branch_name'] = bank.getBankBranch()
                if 'branch_city' not in vals:
                    vals['branch_city'] = bank.getBankCity()
                if 'branch_state' not in vals:
                    stateObj = self.env['res.country.state'].search([('name', '=ilike', bank.getBankState())])
                    vals['branch_state'] = stateObj.name
                    vals['branch_country'] = stateObj.country_id.name
                if 'branch_address' not in vals:
                    bankAddr = bank.getBankAddress()
                    vals['branch_address'] = bankAddr[:-6].strip().strip(',')
                    vals['branch_zipcode'] = bankAddr[-6:].strip().strip(',')
        except Exception as e:
            logging.info("Error in IFSC Code")
            logging.info(e)
        res = super(employee_profile, self).create(vals)
        self.env['employee.audit.trail'].create({'employee_id': res.id, 'company_id': res.company_id.id, 'field_description': 'Employee Profile is created', 'value_from': '', 'value_to': '', 'user_id': uid, 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', '')})
        password = ''.join(secrets.choice(string.ascii_letters + string.digits) for i in range(6))
        # password = 'Welcome'  # hardcoding for testing purpose
        usr_obj = self.env['res.users']
        partner = self.env['res.partner']
        cr.execute("""SELECT id FROM res_users WHERE login ilike '{0}'""".format(vals['email']))
        exisiting_usr_obj = cr.fetchone()
        if exisiting_usr_obj:
            self.browse(res.id).write({'user_id': exisiting_usr_obj[0]})
        else:
            partner_id = partner.create({'name': vals['first_name'] + " " + vals['last_name'], 'email': vals['email'],
                                          'image_1920': vals['image'] if 'image' in vals else None,
                                          'street': vals['permanent_address_street'] if 'permanent_address_street' in vals else None,
                                          'street2': vals['permanent_address_street2'] if 'permanent_address_street2' in vals else None,
                                          'zip': vals['permanent_address_zipcode'] if 'permanent_address_zipcode' in vals else None,
                                          'city': vals['permanent_address_city'] if 'permanent_address_city' in vals else None,
                                          'state_id': vals['permanent_address_state_id'] if 'permanent_address_state_id' in vals else None,
                                          'country_id': vals['permanent_address_country_id'] if 'permanent_address_country_id' in vals else None})
            if partner_id:
                partner_mobile = ''
                if 'mobile' in vals and vals['mobile']:
                    partner_mobile = vals['mobile_country_code'] + vals['mobile']
                user_vals = {'login': vals['email'], 'password': password, 'company_id': res.company_id.id, 'partner_id': partner_id.id, 'odoobot_state': 'disabled',  # 'alias_id':1,'candidate_flag':True,
                             'name': vals['first_name'] + " " + (vals['last_name'] or ''), 'mobile': partner_mobile}
                # logging.info("employee_user_vals")
                # logging.info(user_vals)
                res_id = usr_obj.with_context(no_reset_password=True).create(user_vals)
                if res_id and res:
                    res.write({'user_id': res_id.id})
                employee_group = self.env['res.groups'].search([('name', '=', 'Employee')])
                if employee_group:
                    cr.execute('''
                            INSERT INTO res_groups_users_rel (uid,gid) values(%s,%s)
                                 ''', (res_id.id, employee_group.id))
                if candidate_id:
                    employeeSupportingDocuments = []
                    signedOfferLetterID = self.env['document.type'].search([('name', '=', 'Signed Offer Letter')]).id
                    candidateSupportingDocObj = self.env['candidate.supporting.documents'].search_read([('candidate_id', '=', int(candidate_id))], fields=['document_file_name', 'document_type_id', 'id', 'candidate_id'])
                    if candidateSupportingDocObj:
                        # linked_doc_ids = []
                        candidate_ids = []
                        removeOfferIndex = []
                        for index, docObj in enumerate(candidateSupportingDocObj):
                            document_type_id = docObj['document_type_id'][0] if docObj['document_type_id'] else False
                            document_file = None
                            candidate_ids.append(docObj['candidate_id'][0])
                            attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'candidate.supporting.documents'), ('res_id', '=', int(docObj['id'])), ('res_field', '=', 'document_file')], ['raw'])
                            if attachment_data and len(attachment_data):
                                document_file = base64.b64encode(attachment_data[0]['raw']).decode()
                            if document_type_id == signedOfferLetterID:
                                res.write({'signed_offer_letter': document_file, 'signed_offer_letter_name': docObj['document_file_name']})
                                removeOfferIndex.append(index)
                            else:
                                docObj.update({'document_file': document_file})
                                docObj.update({'employee_id': res.id})
                                docObj['document_type_id'] = docObj['document_type_id'][0] if docObj['document_type_id'] else False
                                docObj.pop('id')
                                docObj.pop('candidate_id')
                                docObj.pop('document_file_size')
                        if removeOfferIndex and len(removeOfferIndex) > 0:
                            del candidateSupportingDocObj[removeOfferIndex[0]]
                        employeeSupportingDocuments.extend(candidateSupportingDocObj)
                        # self.env['employee.supporting.documents'].save_supporting_document_data(candidateSupportingDocObj)
                    candidateSalaryDetailsObj = self.env['candidate.increment.letter.data'].with_context(active_test=False).search_read([('candidate_id', '=', int(candidate_id))], fields=['candidate_id', 'effective_date', 'fiscalyear_id', 'status', 'notice', 'employee_designation', 'employee_location', 'template_id', 'document_signature', 'increment_component_data', 'active', 'type', 'is_current_salary_structure'], order='effective_date desc', limit=1)
                    if candidateSalaryDetailsObj:
                        linked_doc_ids = []
                        candidate_ids = []
                        for salaryObj in candidateSalaryDetailsObj:
                            candidate_ids.append(salaryObj['candidate_id'][0])
                            salaryObj.update({'employee_id': res.id})
                            salaryObj['fiscalyear_id'] = salaryObj['fiscalyear_id'][0] if salaryObj['fiscalyear_id'] else False
                            salaryObj.pop('id')
                            salaryObj.pop('candidate_id')
                        self.env['employee.increment.letter.data'].save_employee_salary_data(candidateSalaryDetailsObj[0])
                        if candidate_ids and len(candidate_ids) > 0:
                            self.env['candidate.supporting.documents'].search([('candidate_id', 'in', candidate_ids), ('id', 'not in', linked_doc_ids)]).unlink()
                            self.env['candidate.increment.letter.data'].search([('candidate_id', 'in', candidate_ids), ('id', 'not in', linked_doc_ids)]).unlink()
                    
                    candidateEducationDetailsObj = self.env['candidate.education.details'].with_context(active_test=False).search_read([('candidate_id', '=', int(candidate_id))])
                    if candidateEducationDetailsObj:
                        linked_edu_ids = []
                        for eduObj in candidateEducationDetailsObj:
                            eduObj.update({'employee_id': res.id})
                            eduObj.pop('id')
                            eduObj.pop('candidate_id')
                            eduObj['id'] = False
                            self.env['employee.education.details'].save_employee_education_details(eduObj)
                        self.env['candidate.education.details'].search([('candidate_id', '=', int(candidate_id))]).unlink()

                    # candidateAppointmentLetterObj = self.env['candidate.appointment.letter'].with_context(active_test=False).search_read([('is_active', '=', True), ('candidate_id', '=', int(candidate_id))])
                    # if candidateAppointmentLetterObj:
                    #     otherDocumentID = self.env['document.type'].search([('name', '=', 'Appointment Letter')]).id
                    #     for candidateAppointmentLetter in candidateAppointmentLetterObj:
                    #         supportingObj = {'employee_id': res.id,
                    #                          'document_file_name': candidateAppointmentLetter['appointment_letter_file_name'],
                    #                          'document_type_id': otherDocumentID,
                    #                          'document_file': candidateAppointmentLetter['appointment_letter_file']}
                    #         employeeSupportingDocuments.append(supportingObj)
                    candidateAppointmentLetterObj = self.env['candidate.appointment.letter'].search([('candidate_id', '=', int(candidate_id))])
                    if candidateAppointmentLetterObj:
                        candidateAppointmentLetterObj.unlink()
                    if employeeSupportingDocuments:
                        self.env['employee.supporting.documents'].save_supporting_document_data(employeeSupportingDocuments)
                    self.env['candidate.profile'].search([('id', '=', int(candidate_id))]).unlink()
                if xploria_mail_password and res.is_active:
                    self.with_context(context).send_xploria_mail_credentials_email(res, xploria_mail_password)
                if res.is_active:
                    self.with_context(context).send_initiated_email(res, user_vals)
        return res

    @api.model
    def get_employee_email_audit_details(self, data):
        cr = self._cr
        # email_audit_data = self.env['employee.mail.correspondence'].search_read([('employee_id','=',int(data['employee_id']))])
        cr.execute(""" SELECT mail_date_sent, mail_to, mail_cc, mail_subject, mail_body, state, mail_sender as mail_from,id
            FROM employee_mail_correspondence
            WHERE employee_id = {0}""".format(int(data['employee_id'])))
        email_audit_data = cr.dictfetchall()
        # correspondence_ids = self.env['employee.mail.correspondence'].search([('employee_id','=',int(data['employee_id']))]).ids
        # email_attachments = []
        # for correspondence_id in correspondence_ids:
        #    email_attachments.append(self.env['employee.mail.correspondence.attachment'].search_read([('correspondence_id','=',int(correspondence_id))],fields=['id','name','attachment_file']))
        # print('Email Attachments = {0}'.format(email_attachments))
        for audit in email_audit_data:
            audit['mail_date_sent_str'] = self.convert_datetime_field(audit['mail_date_sent'], self.env.user)
            email_attachments = self.env['employee.mail.correspondence.attachment'].search_read([('correspondence_id', '=', audit['id'])], fields=['id', 'name', 'attachment_file', 'correspondence_id'])
            for email_attachment in email_attachments:
                if email_attachment['correspondence_id'][0] == audit['id']:
                    audit['mail_body'] = audit['mail_body'] + '''<footer><a class="view_employee_email_attach_doc" data_file_name="{0}" data_id="{1}" href="javascript:;">
                                                            {2}
                                                        </a></footer>'''.format(email_attachment['name'], email_attachment['id'], email_attachment['name'])
        return email_audit_data

    @api.model
    def get_employee_audit_details(self, data):
        cr = self._cr
        # audit_data = self.env['employee.audit.trail'].search_read([('employee_id','=',int(data['employee_id']))])
        cr.execute(""" SELECT audit.last_modified_datetime, rp.name, 
            CASE WHEN audit.field_description ilike '%created%' OR (audit.value_from = '' AND value_to = '') THEN audit.field_description
            ELSE CONCAT_WS(' ',audit.field_description,'has been modified from',COALESCE(NULLIF(audit.value_from,''),'Null'),'to', audit.value_to)
            END as remarks
            FROM employee_audit_trail audit
            LEFT JOIN res_users res ON res.id = audit.user_id
            LEFT JOIN res_partner rp ON rp.id = res.partner_id
            WHERE audit.employee_id = {0}""".format(data['employee_id']))
        audit_data = cr.dictfetchall()
        for audit in audit_data:
            if audit['last_modified_datetime']:
                audit['last_modified_datetime_str'] = self.convert_datetime_field(audit['last_modified_datetime'], self.env.user)
        return audit_data

    @api.model
    def validate_education_employment_details(self, data):
        mandatory_education_types = ['Higher', 'Secondary', 'Graduation']
        warning_message = ''
        if data['record_id']:
            for education_type in mandatory_education_types:
                education_warning_message = ''
                edu_count = self.env['employee.education.details'].search_count([('employee_id', '=', int(data['record_id'])), ('education_type', '=', education_type)])
                if edu_count == 0:
                    education_warning_message += '<li> Please Enter {0} Education Details </li>'.format(education_type)
                warning_message += education_warning_message
            exp_count = self.env['employee.employment.details'].search_count([('employee_id', '=', int(data['record_id']))])
            if exp_count == 0:
                warning_message += '<li> Please Enter Employment Details </li>'
        if warning_message != '':
            return {'status': False, 'warning_message': warning_message}
        else:
            return {'status': True, 'warning_message': warning_message}

    @api.model
    def validate_employment_details(self, data):
        """
        """
        cr = self.env.cr
        warning_message = ''
        if data['record_id']:
            employee_obj = self.env['employee.profile'].search([('id', '=', int(data['record_id']))])
            if not employee_obj.is_fresher:
                cr.execute('''
                    SELECT eed.is_last_company = true, eed.organisation_name,
                    (SELECT COUNT(id) FROM employee_payslip_information WHERE employee_employment_id = eed.id)
                    FROM employee_employment_details eed
                    WHERE employee_id = {0} ORDER BY start_date DESC;
                '''.format(data['record_id']))
                results = cr.dictfetchall()
                if results:
                    for index, is_latest_company_checked in enumerate(results):
                        if index == 0 and is_latest_company_checked['count'] == 0:
                            warning_message += '<li> Please Check Last Company Option in Most Recent Employment Details and Upload Paylsips </li>'
                else:
                    warning_message += '<li> Last Company Option has not been checked for Most Recent Employment Details. Please Check Last Company Option in Most Recent Employment Details and Upload Paylsips </li>'
        if warning_message != '':
            return {'status': False, 'warning_message': warning_message}
        else:
            return {'status': True, 'warning_message': warning_message}

    @api.model
    def submit_employee_profile_data(self, data):
        if data['record_id']:
            data['employee_profile_data']['status'] = 'Submitted'
            # data['employee_profile_data']['submitted_datetime'] = datetime.datetime.utcnow()
            self.env['employee.profile'].save_employee_profile_data(data)
            self.send_submitted_email(data['record_id'])
        return True

    def send_submitted_email(self, employee_id):
        cr = self.env.cr
        dataObj = {}
        # adminEmailObj = False
        employeeObj = self.env['employee.profile'].browse(int(employee_id))
        mail_corres_obj = self.env['employee.mail.correspondence']
        # mail_server_result = EmailConfig.get_server_config(self, cr)
        dataObj.update({'empObj': employeeObj})

        # Email To Admin
        admin_email_list = EmailConfig.getAdminEmail(self, cr)
        admin_submission_template = self.env['email.template'].search_read([('name', '=', 'Profile Submission - Admin')], ['email_subject', 'email_body'])
        if admin_submission_template and admin_submission_template[0]:
            email_body = admin_submission_template[0]['email_body']
            email_subject = admin_submission_template[0]['email_subject']
        else:
            logging.error('Configure Email Template name as - "Profile Submission - Admin"')
            email_body = ''
            email_subject = ''
        if email_body:
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Profile Submission - Admin')
            email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Profile Submission - Admin')
            mail_corres_obj.send_automated_email(email_subject, email_body, admin_email_list, '', employeeObj)
        return True

    @api.model
    def approve_employee_profile_form(self, employee_id):
        """
        """
        if employee_id:
            employee_obj = self.env['employee.profile'].search([('id', '=', int(employee_id))])
            employee_obj.status = 'Approved'
        return True

    @api.model
    def save_employee_profile_data(self, data):
        # cr = self.env.cr
        # linked_employment_ids = []
        linked_family_member_ids = []
        if 'employee_profile_data' in data and 'actual_date_of_birth' in data['employee_profile_data']:
            if data['employee_profile_data']['actual_date_of_birth']:
                data['employee_profile_data']['actual_date_of_birth'] = datetime.datetime.strptime(data['employee_profile_data']['actual_date_of_birth'], "%d/%m/%Y")  # .strftime('%Y-%m-%d')
            else:
                data['employee_profile_data']['actual_date_of_birth'] = False
        if 'employee_profile_data' in data and 'date_of_birth' in data['employee_profile_data']:
            if data['employee_profile_data']['date_of_birth']:
                data['employee_profile_data']['date_of_birth'] = datetime.datetime.strptime(data['employee_profile_data']['date_of_birth'], "%d/%m/%Y")  # .strftime('%Y-%m-%d')
            else:
                data['employee_profile_data']['date_of_birth'] = False
        if 'employee_profile_data' in data and 'date_of_joining' in data['employee_profile_data']:
            if data['employee_profile_data']['date_of_joining']:
                data['employee_profile_data']['date_of_joining'] = datetime.datetime.strptime(data['employee_profile_data']['date_of_joining'], "%d/%m/%Y")  # .strftime('%Y-%m-%d')
            else:
                data['employee_profile_data']['date_of_joining'] = False
        # if 'employee_profile_data' in data and 'permanent_duration_of_stay_from' in data['employee_profile_data'] and data['employee_profile_data']['permanent_duration_of_stay_from']:
        #     data['employee_profile_data']['permanent_duration_of_stay_from'] = datetime.datetime.strptime(data['employee_profile_data']['permanent_duration_of_stay_from'],"%d/%m/%Y")#.strftime('%Y-%m-%d')
        # if 'employee_profile_data' in data and 'current_duration_of_stay_from' in data['employee_profile_data']  and data['employee_profile_data']['current_duration_of_stay_from']:
        #     data['employee_profile_data']['current_duration_of_stay_from'] = datetime.datetime.strptime(data['employee_profile_data']['current_duration_of_stay_from'],"%d/%m/%Y")#.strftime('%Y-%m-%d')
        # if 'employee_profile_data' in data and 'permanent_duration_of_stay_to' in data['employee_profile_data']  and data['employee_profile_data']['permanent_duration_of_stay_to']:
        #     data['employee_profile_data']['permanent_duration_of_stay_to'] = datetime.datetime.strptime(data['employee_profile_data']['permanent_duration_of_stay_to'],"%d/%m/%Y")#.strftime('%Y-%m-%d')
        # if 'employee_profile_data' in data and 'current_duration_of_stay_to' in data['employee_profile_data']  and data['employee_profile_data']['current_duration_of_stay_to']:
        #     data['employee_profile_data']['current_duration_of_stay_to'] = datetime.datetime.strptime(data['employee_profile_data']['current_duration_of_stay_to'],"%d/%m/%Y")#.strftime('%Y-%m-%d')
        insurance_doc = None
        insurance_doc_name = ''
        if 'employee_insurance_doc' in data['employee_profile_data']:
            insurance_doc = data['employee_profile_data']['employee_insurance_doc']
            data['employee_profile_data'].pop('employee_insurance_doc')

        if 'employee_insurance_doc_name' in data['employee_profile_data']:
            insurance_doc_name = data['employee_profile_data']['employee_insurance_doc_name']
            data['employee_profile_data'].pop('employee_insurance_doc_name')

        if data['record_id']:
            record_id = int(data['record_id'])
            self.env['employee.profile'].browse(record_id).write(data['employee_profile_data'])
        else:
            record_id = self.env['employee.profile'].create(data['employee_profile_data']).id
            data['record_id'] = record_id

        # if not insurance_doc_name:
        #     self.env['employee.insurance.card.data'].search([('employee_id','=',int(record_id))]).unlink()

        if insurance_doc:
            empinsuranceObj = self.env['employee.insurance.card.data'].search([('employee_id', '=', int(record_id))])
            if empinsuranceObj:
                empinsuranceObj.write({'filename': insurance_doc_name, 'file_data': insurance_doc})
            else:
                self.env['employee.insurance.card.data'].create({'filename': insurance_doc_name, 'file_data': insurance_doc, 'employee_id': int(record_id)})

        if 'family_members_data' in data and data['family_members_data']:
            for family_member in data['family_members_data']:
                family_member['employee_id'] = record_id
                if family_member['date_of_birth']:
                    family_member['date_of_birth'] = datetime.datetime.strptime(family_member['date_of_birth'], "%d/%m/%Y")  # .strftime("%d/%m/%Y")
                else:
                    family_member['date_of_birth'] = False
                if not family_member['id']:
                    family_mmber_obj = self.env['employee.family.details'].create(family_member)
                    linked_family_member_ids.append(family_mmber_obj.id)
                else:
                    family_member['id'] = int(family_member['id'])
                    self.env['employee.family.details'].browse(family_member['id']).write(family_member)
                    linked_family_member_ids.append(family_member['id'])
            self.env['employee.family.details'].search([('employee_id', '=', record_id), ('id', 'not in', linked_family_member_ids)]).unlink()
        return True

    def write(self, vals):
        record_id = self.id
        if 'actual_date_of_birth' in vals:
            if not vals['actual_date_of_birth']:
                vals.pop('actual_date_of_birth')
        if 'date_of_birth' in vals:
            if not vals['date_of_birth']:
                vals.pop('date_of_birth')
        if 'date_of_joining' in vals:
            if not vals['date_of_joining']:
                vals.pop('date_of_joining')
        self.create_employee_audit_trail(record_id, vals)
        if 'image' in vals and vals['image']:
            partner_obj = dict()
            partner_obj['image_1920'] = vals['image']
            self.user_id.partner_id.write(partner_obj)
        if vals and 'is_active' in vals:
            self.user_id.write({'active': vals['is_active']})
        if vals and 'email' in vals:
            self.user_id.write({'email': vals['email'], 'login': vals['email']})

        partner_obj = dict()
        if 'permanent_address_street' in vals and vals['permanent_address_street']:
            partner_obj.update({'street': vals['permanent_address_street']})
        if 'permanent_address_street2' in vals and vals['permanent_address_street2']:
            partner_obj.update({'street2': vals['permanent_address_street2']})
        if 'permanent_address_zipcode' in vals and vals['permanent_address_zipcode']:
            partner_obj.update({'zip': vals['permanent_address_zipcode']})
        if 'permanent_address_city' in vals and vals['permanent_address_city']:
            partner_obj.update({'city': vals['permanent_address_city']})
        if 'permanent_address_state_id' in vals and vals['permanent_address_state_id']:
            partner_obj.update({'state_id': vals['permanent_address_state_id']})
        if 'permanent_address_country_id' in vals and vals['permanent_address_country_id']:
            partner_obj.update({'country_id': vals['permanent_address_country_id']})

        self.user_id.partner_id.write(partner_obj)
        employee_profile_obj = super(employee_profile, self).write(vals)
        return employee_profile_obj

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        result = super(employee_profile, self).read(fields=fields, load=load)
        context = self.env.context
        for employee_profile_obj in result:
            if (context and 'show_raw_date' not in context) or not bool(context):
                if 'image' in employee_profile_obj and employee_profile_obj['image']:
                    employee_profile_obj['image'] = employee_profile_obj['image'].decode()
                if 'date_of_birth' in employee_profile_obj and employee_profile_obj['date_of_birth']:
                    employee_profile_obj['date_of_birth'] = employee_profile_obj['date_of_birth'].strftime("%d/%m/%Y")
                else:
                    employee_profile_obj['date_of_birth'] = None
                if 'terminated_date' in employee_profile_obj and employee_profile_obj['terminated_date']:
                    employee_profile_obj['terminated_date'] = employee_profile_obj['terminated_date'].strftime("%d/%m/%Y")
                else:
                    employee_profile_obj['terminated_date'] = None
                if 'actual_date_of_birth' in employee_profile_obj and employee_profile_obj['actual_date_of_birth']:
                    employee_profile_obj['actual_date_of_birth'] = employee_profile_obj['actual_date_of_birth'].strftime("%d/%m/%Y")
                else:
                    employee_profile_obj['actual_date_of_birth'] = None
                if 'initiated_datetime' in employee_profile_obj and employee_profile_obj['initiated_datetime']:
                    employee_profile_obj['initiated_datetime'] = employee_profile_obj['initiated_datetime'].strftime("%d/%m/%Y")
                else:
                    employee_profile_obj['initiated_datetime'] = None
                if 'submitted_datetime' in employee_profile_obj and employee_profile_obj['submitted_datetime']:
                    employee_profile_obj['submitted_datetime'] = employee_profile_obj['submitted_datetime'].strftime("%d/%m/%Y")
                else:
                    employee_profile_obj['submitted_datetime'] = None
                if 'create_date' in employee_profile_obj and employee_profile_obj['create_date']:
                    employee_profile_obj['create_date'] = employee_profile_obj['create_date'].strftime("%d/%m/%Y")
                else:
                    employee_profile_obj['create_date'] = None
                if 'date_of_joining' in employee_profile_obj and employee_profile_obj['date_of_joining']:
                    employee_profile_obj['date_of_joining'] = employee_profile_obj['date_of_joining'].strftime("%d/%m/%Y")
                else:
                    employee_profile_obj['date_of_joining'] = None
                if 'relieving_date' in employee_profile_obj and employee_profile_obj['relieving_date']:
                    employee_profile_obj['relieving_date'] = employee_profile_obj['relieving_date'].strftime("%d/%m/%Y")
                else:
                    employee_profile_obj['relieving_date'] = None
                if 'resigning_date' in employee_profile_obj and employee_profile_obj['resigning_date']:
                    employee_profile_obj['resigning_date'] = employee_profile_obj['resigning_date'].strftime("%d/%m/%Y")
                else:
                    employee_profile_obj['resigning_date'] = None
                if 'signed_offer_letter' in employee_profile_obj and employee_profile_obj['signed_offer_letter']:
                    employee_profile_obj['signed_offer_letter'] = employee_profile_obj['signed_offer_letter'].decode()
                    if 'id' in employee_profile_obj and employee_profile_obj['id']:
                        employee_profile_obj['signed_offer_letter_size'] = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.profile'), ('res_id', '=', int(employee_profile_obj['id'])), ('res_field', '=', 'signed_offer_letter')], ['file_size'])
                        employee_profile_obj['signed_offer_letter_size'] = employee_profile_obj['signed_offer_letter_size'][0]['file_size'] if employee_profile_obj['signed_offer_letter_size'] and employee_profile_obj['signed_offer_letter_size'][0] else ''
        return result

    @api.model
    def initiate_terminate_process(self, data):
        employee_id = data['employee_id']
        data = data['data']
        data['terminated_date'] = datetime.datetime.strptime(data['terminated_date'], "%d/%m/%Y")  # datetime.datetime.utcnow()
        data['is_active'] = False
        data['status'] = 'Terminated'
        self.env['employee.profile'].browse(employee_id).write(data)
        return True

    @api.model
    def initiate_exit_process(self, data):
        uid = self.env.user.id
        last_modified_datetime = datetime.datetime.utcnow()
        employee_id = data['employee_id']
        data = data['data']
        if data['relieving_date']:
            data['relieving_date'] = datetime.datetime.strptime(data['relieving_date'], "%d/%m/%Y")  # .strftime('%Y-%m-%d')
        if data['resigning_date']:
            data['resigning_date'] = datetime.datetime.strptime(data['resigning_date'], "%d/%m/%Y")  # .strftime('%Y-%m-%d')
        # data['is_active'] = False
        empObj = self.env['employee.profile'].browse(employee_id)
        empObj.write(data)
        self.env['employee.audit.trail'].create({'employee_id': employee_id, 'company_id': empObj.company_id.id, 'field_description': 'Exit Process has been Initiated', 'value_from': '', 'value_to': '', 'user_id': uid, 'last_modified_datetime': last_modified_datetime, 'remarks': ''})
        self.generate_resignation_letter(employee_id)
        # self.send_resignation_letter(employee_id)
        return True

    def deactivate_relieved_employees(self):
        cr = self._cr
        cr.execute(""" SELECT id
            FROM employee_profile
            WHERE relieving_date is not null
            AND relieving_date <= (now() AT TIME ZONE 'UTC')
            AND is_active = true""")
        data = cr.fetchall()
        for id in data:
            self.env['employee.profile'].browse(id[0]).write({'is_active': False, 'status': 'Relieved'})
            resignDocObj = self.env['employee.resignation.documents'].search([('employee_id', '=', id[0])])
            if not resignDocObj:
                self.generate_resignation_letter(id[0])  # self.send_resignation_letter(id[0])
        return True

    def send_relieving_letter_employees(self):
        cr = self._cr
        cr.execute(""" SELECT employee_id
                    FROM employee_exit_data
                    WHERE checklist_completed_datetime is not null
                    AND checklist_completed_datetime = (now() AT TIME ZONE 'UTC')
                    AND is_active = true""")
        relieved_data = cr.fetchall()
        for exit_id in relieved_data:
            # self.env['employee.profile'].browse(exit_id[0]).write({'is_active': False, 'status': 'Relieved'})
            resignDocObj = self.env['employee.resignation.documents'].search([('employee_id', '=', exit_id[0])])
            if not resignDocObj:
                self.send_resignation_letter(exit_id[0])
        return True

    def send_employees_birthday_wish(self):
        cr = self._cr
        dataObj = {}
        cr.execute("""SELECT DISTINCT email, id
        FROM employee_profile 
        WHERE ((actual_date_of_birth is not null 
        and to_char(actual_date_of_birth,'MM/DD') = to_char((now() at time zone 'Asia/Kolkata')::date,'MM/DD')) 
        OR to_char(date_of_birth,'MM/DD') = to_char((now() at time zone 'Asia/Kolkata')::date,'MM/DD'))
        AND is_active = True;""")
        emailIds = cr.fetchall()
        mail_corres_obj = self.env['employee.mail.correspondence']
        for empemail in emailIds:
            empObj = self.env['employee.profile'].browse(empemail[1])
            dataObj.update({'empObj': empObj})
            birthday_wish_template = self.env['email.template'].search_read([('name', '=', 'Birthday Wishes')], ['email_subject', 'email_body'])
            if birthday_wish_template and birthday_wish_template[0]:
                email_subject = birthday_wish_template[0]['email_subject']
                email_body = birthday_wish_template[0]['email_body']
                email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Birthday Wishes')
                email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Birthday Wishes')
                mail_corres_obj.send_automated_email(email_subject, email_body, empemail[0], '', empObj, trackAudit=False)
        return True

    def send_employees_work_anniversary_wish(self):
        cr = self._cr
        dataObj = {}
        cr.execute("""SELECT DISTINCT email, id
        FROM employee_profile 
        WHERE to_char(date_of_joining,'MM/DD') = to_char((now() at time zone 'Asia/Kolkata')::date,'MM/DD')
        AND is_active = True;""")
        emailIds = cr.fetchall()
        mail_corres_obj = self.env['employee.mail.correspondence']
        for empemail in emailIds:
            empObj = self.env['employee.profile'].browse(empemail[1])
            dataObj.update({'empObj': empObj})
            work_anniversary_wish_template = self.env['email.template'].search_read([('name', '=', 'Work Anniversary Wishes')], ['email_subject', 'email_body'])
            # logging.info(work_anniversary_wish_template)
            if work_anniversary_wish_template and work_anniversary_wish_template[0]:
                email_subject = work_anniversary_wish_template[0]['email_subject']
                email_body = work_anniversary_wish_template[0]['email_body']
                email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Work Anniversary Wishes')
                email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Work Anniversary Wishes')
                mail_corres_obj.send_automated_email(email_subject, email_body, empemail[0], '', empObj, trackAudit=False)
            # logging.info(empemail[0])
            # logging.info(empObj)
            # logging.info(email_subject)
            # logging.info(email_body)
            return True

    @api.model
    def generate_resignation_letter(self, employee_id):
        dataObj = {}
        empObj = self.env['employee.profile'].browse(employee_id)
        dataObj.update({'empObj': empObj})
        mail_corres_obj = self.env['employee.mail.correspondence']
        resignation_letter_template = self.env['email.template'].search_read([('name', '=', 'Relieving Letter')], ['email_subject', 'email_body'])
        if resignation_letter_template and resignation_letter_template[0]:
            options = {'page-size': 'Letter', 'margin-top': '0.75in', 'margin-right': '0.75in', 'margin-bottom': '0.75in', 'margin-left': '0.75in', 'encoding': "UTF-8", 'no-outline': None}
            template_body = resignation_letter_template[0]['email_body']
            template_body = mail_corres_obj.getEmailDataParsed(template_body or '', dataObj, 'Relieving Letter')
            template_body = "<meta charset='UTF-8'/><div style='font-family: Calibri !important;'>" + template_body + "</div>"
            template_body = template_body.replace("&nbsp;", ' ')
            if "Windows" in platform.system():
                bin_path = tools.config['bin_path']
                bin_path = bin_path.replace('\\', '\\\\')
                bin_path = bin_path.strip() + "\\\\wkhtmltopdf.exe"
                path_wkthmltopdf = os.path.join(bin_path).encode('utf-8')
                config = pdfkit.configuration(wkhtmltopdf=path_wkthmltopdf)
                pdf_content = pdfkit.from_string(input=template_body, options=options, configuration=config)
            else:
                pdf_content = pdfkit.from_string(input=template_body, options=options)
            # specific_paperformat_args = {
            #                         'page-size': 'Letter',
            #                         'margin-top': '0.75in',
            #                         'margin-right': '2in',
            #                         'margin-bottom': '0.75in',
            #                         'margin-left': '2in',
            #                         'encoding': "UTF-8",
            #                         'no-outline': None
            #                     }
            # pdf_content = self.env['ir.actions.report']._run_wkhtmltopdf(
            #     [template_body.encode()],
            #     landscape=context.get('landscape'),
            #     specific_paperformat_args=specific_paperformat_args,
            #     set_viewport_size=context.get('set_viewport_size'),
            # )
            resignDocObj = self.env['employee.resignation.documents'].search([('employee_id', '=', employee_id)])
            if resignDocObj:
                resignDocObj.unlink()
            self.env['employee.resignation.documents'].create({'employee_id': employee_id, 'filename': "Relieving Letter.pdf", 'file_data': base64.b64encode(pdf_content)})
        return True

    @api.model
    def send_resignation_letter(self, employee_id):
        attachmentList = []
        dataObj = {}
        empObj = self.env['employee.profile'].browse(employee_id)
        dataObj.update({'empObj': empObj})
        mail_corres_obj = self.env['employee.mail.correspondence']
        resignation_email_template = self.env['email.template'].search_read([('name', '=', 'Employee Resignation Email')], ['email_subject', 'email_body'])
        if resignation_email_template and resignation_email_template[0]:
            resignDocObj = self.env['employee.resignation.documents'].search([('employee_id', '=', employee_id)], limit=1)
            if resignDocObj:
                attachmentList = [{'file_name': resignDocObj.filename, 'data': resignDocObj.file_data}]
            email_subject = resignation_email_template[0]['email_subject']
            email_body = resignation_email_template[0]['email_body']
            email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Employee Resignation Email')
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Employee Resignation Email')
            if empObj.is_active:
                mail_corres_obj.send_automated_email(email_subject, email_body, empObj.email, '', empObj, trackAudit=True, attachmentList=attachmentList)
            else:
                if empObj.personal_email:
                    mail_corres_obj.send_automated_email(email_subject, email_body, empObj.personal_email, '', empObj, trackAudit=True, attachmentList=attachmentList)
        return True

    @api.model
    def get_email_attachment_document_file_data(self, data):
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.mail.correspondence.attachment'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', 'attachment_file')], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}

    @api.model
    def get_employee_data(self, data):
        queryCondition = ""
        if not data:
            data = {}
        query = """
            SELECT id, employee_internal_id, CONCAT_WS(' ',first_name, middle_name, last_name) as employee_name, email, mobile as phone_number,
            to_char(date_of_joining, 'DD/MM/YYYY') doj, COALESCE(work_location,'') work_location, date_of_joining, is_active,
            alternate_mobile, status, to_char(relieving_date, 'DD/MM/YYYY') dor, relieving_date
            FROM employee_profile ep
            WHERE 1=1 
        """
        query = query + ' %(where)s'
        seach_data = self.env['employee.profile']._search([])
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(seach_data, int) and not isinstance(seach_data, list):
            from_clause, where_clause, where_clause_params = seach_data.get_sql()
            where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause, 'ep')
            where_clause = "and " + where_clause if where_clause else where_clause
            if where_clause_params and where_clause_params[0] and not isinstance(where_clause_params[0], int):
                if isinstance(where_clause_params[0], int):
                    where_clause_params = where_clause_params[0]
                else:
                    where_clause_params = where_clause_params[0][0]
                where_clause = where_clause.replace('IN %s', '= %s')
                query = query % {'where': prefix_term('', where_clause)}
                query = query % where_clause_params
            else:
                query = query % {'where': prefix_term('', where_clause)}
                query = query % tuple(where_clause_params)
        if 'search' in data:
            search_dict = data['search']
            if re.match(r'({).*(})$', search_dict) and len(literal_eval(search_dict)) >= 1:
                queryCondition = ''
                filter_dict = literal_eval(search_dict)
                if 'global_search_value' in filter_dict and filter_dict['global_search_value']:
                    queryCondition += ''' and (CONCAT_WS(' ',ep.first_name, ep.middle_name, ep.last_name)::text ilike '%s'
                                    OR CONCAT_WS(' ', ep.first_name, ep.last_name)::text ilike '%s'
                                    OR to_char(ep.date_of_joining,'DD/MM/YYYY') ilike '%s'
                                    OR ep.email::text ilike '%s'
                                    OR CONCAT_WS(' ',ep.mobile_country_code,CONCAT_WS(' ',substring(ep.mobile,1 ,5),substring(ep.mobile,6)))::text ilike '%s'
                                    OR ep.status::text ilike '%s'
                                    OR ep.employee_internal_id::text ilike '%s' )
                          ''' % ('%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%')
                if 'status_filter' in filter_dict and filter_dict['status_filter']:
                    status_filter = filter_dict['status_filter']
                    queryCondition += ''' AND ( '''
                    if 'All' in status_filter:
                        status_filter = []
                    if 'Initiated' in status_filter:
                        queryCondition += ''' (ep.status = 'Initiated' and ep.is_active = True) or '''
                    if 'Submitted' in status_filter:
                        queryCondition += ''' (ep.status = 'Submitted' and ep.is_active = True) or '''
                    if 'Approved' in status_filter:
                        queryCondition += ''' (ep.status = 'Approved' and ep.is_active = True) or '''
                    if 'In Active' in status_filter:
                        queryCondition += ''' ep.is_active = False '''
                    if 'In Active' not in status_filter:
                        if isinstance(status_filter, list) and len(status_filter) > 0:
                            for index in range(0, len(status_filter)):
                                if index == 0:
                                    queryCondition += '''  ep.status::text ilike '%s' and ep.is_active = True ''' % ('%' + status_filter[index] + '%')
                                else:
                                    queryCondition += ''' or ep.status::text ilike '%s' and ep.is_active = True''' % ('%' + status_filter[index] + '%')
                        else:
                            if status_filter:
                                queryCondition += '''  ep.status::text ilike '%s' and ep.is_active = True ''' % ('%' + status_filter + '%')
                            else:
                                queryCondition += ''' ep.is_active = True and 1=1'''
                    queryCondition += ''' ) '''
        if data['length'] == -1:
            queryOrder = ''' ORDER BY %s  OFFSET %s  ''' % (data['order'], data['start'])
        else:
            queryOrder = ''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'], data['start'], data['length'])
        data = self.execute_tree_view(query, queryCondition, queryOrder)
        form_action_id = self.env['ir.actions.client'].sudo().search([('tag', '=', 'hr.xploria.candidate.profile.form.view'), ('context', '=', '{}')])
        data['form_action_id'] = form_action_id.id if form_action_id else False
        return data

    @api.model
    def convert_datetime_field(self, datetime_field, user=None):
        if user and user.tz:
            user_tz = user.tz
            if user_tz in pytz.all_timezones:
                if isinstance(datetime_field, datetime.date):
                    return datetime.datetime.strftime(datetime_field, '%d/%m/%Y %H:%M:%S')
                if isinstance(datetime_field, datetime.datetime):
                    old_tz = pytz.timezone('UTC')
                    new_tz = pytz.timezone(user_tz)
                    datetime_field = old_tz.localize(datetime_field).astimezone(new_tz)
                    return datetime.datetime.strftime(datetime_field, '%d/%m/%Y %H:%M:%S')
            else:
                _logger.info("Unknown timezone {}".format(user_tz))

    def send_xploria_mail_credentials_email(self, employeeObj, xploria_mail_password):
        dataObj = {}
        xploria_mail_credentials = {'url': 'https://mail.one.com/', 'xploria_mail_password': xploria_mail_password, 'personal_email': employeeObj.personal_email}

        mail_corres_obj = self.env['employee.mail.correspondence']
        # mail_server_result = EmailConfig.get_server_config(self, cr)
        dataObj.update({'empObj': employeeObj, 'xploria_mail_credentials': xploria_mail_credentials})

        employee_initiation_template = self.env['email.template'].search_read([('name', '=', 'Xploria Mail Credentials - Employee')], ['email_subject', 'email_body'])
        if employee_initiation_template and employee_initiation_template[0]:
            email_body = employee_initiation_template[0]['email_body']
            email_subject = employee_initiation_template[0]['email_subject']
        else:
            logging.error('Configure Email Template name as - "Xploria Mail Credentials - Employee"')
            email_body = ''
            email_subject = ''
        if email_body:
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Xploria Mail Credentials - Employee')
            email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Xploria Mail Credentials - Employee')
            mail_corres_obj.send_automated_email(email_subject, email_body, employeeObj.personal_email, '', employeeObj)

        # if employeeEmailObj:
        #     employeeEmailObj.send()
        return True

    def send_initiated_email(self, employeeObj, user_vals=None):
        # cr = self.env.cr
        dataObj = {}
        mail_corres_obj = self.env['employee.mail.correspondence']
        # mail_server_result = EmailConfig.get_server_config(self, cr)
        dataObj.update({'empObj': employeeObj, 'userVals': user_vals})

        # Email To Employee
        employee_initiation_template = self.env['email.template'].search_read([('name', '=', 'Profile Creation - Employee')], ['email_subject', 'email_body'])
        if employee_initiation_template and employee_initiation_template[0]:
            email_body = employee_initiation_template[0]['email_body']
            email_subject = employee_initiation_template[0]['email_subject']
        else:
            logging.error('Configure Email Template name as - "Profile Creation - Employee"')
            email_body = ''
            email_subject = ''
        if email_body:
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, 'Profile Creation - Employee')
            email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, 'Profile Creation - Employee')
            mail_corres_obj.send_automated_email(email_subject, email_body, employeeObj.email, '', employeeObj)

        # if employeeEmailObj:
        #     employeeEmailObj.send()
        return True

    @api.model
    def execute_tree_view(self, query, queryCondition, queryOrder):
        cr = self.env.cr
        cr.execute('''select count(*) from (''' + query + queryCondition + ''')main''')
        count = cr.fetchone()
        cr.execute(query + queryCondition + queryOrder)
        data = cr.fetchall()
        result = {'count': count and count[0], 'data': data}
        return result

    def download_employee_tds_file(self, data, yearData={}):
        cr = self._cr
        cr.execute(""" SELECT name FROM payslip_components
                --WHERE name not ilike '%Arrear%'
                WHERE company_id = {0}
                ORDER BY CASE WHEN is_earnings = true THEN 1
                WHEN is_deduction = true THEN 2
                END, sequence;""".format(self.env.user.company_id.id))
        payslip_components = cr.fetchall()
        # order_query = """ ORDER BY epp.employee_internal_id ASC """
        where_query = ''
        where_query2 = ''
        join_query = ''
        if yearData:
            if 'fiscalyearid' in yearData and yearData['fiscalyearid']:
                where_query += """ and eppd.fiscalyear_id = {0}""".format(yearData['fiscalyearid'])
            if 'fiscalperiodid' in yearData and yearData['fiscalperiodid']:
                where_query += """ and ap.id = {0}""".format(yearData['fiscalperiodid'])
                where_query2 = """rap.id = {0}""".format(yearData['fiscalperiodid'])
            else:
                where_query2 = """rap.id = erd.fiscalperiod_id"""
            if 'data_type' in yearData and yearData['data_type']:
                if yearData['data_type'] == 'Approved':
                    where_query += """ and eppd.status = 'Approved'"""
                    join_query += """status = 'Approved'"""
                else:
                    join_query += """status is not null"""
            else:
                join_query += """status is not null"""
        if data:
            if len(data) == 1:
                where_query += """ and epp.id = {0}""".format(data[0])
            else:
                where_query += """ and epp.id in {0}""".format(tuple(data))
        query = """
            WITH tab AS 
            (
                SELECT * FROM(SELECT
                    COALESCE(epp.name_as_per_bank_records, CONCAT_WS(' ', epp.first_name, epp.middle_name, epp.last_name)) emp_name,
                    COALESCE(eppd.employee_bank_acc_number, epp.bank_account_number, '') emp_acc_num,
                    COALESCE(eppd.employee_bank_name, epp.bank_name, '') emp_bnk_name,
                    COALESCE(eppd.employee_bank_ifsc_code, epp.ifsc_code, '') emp_ifsc_code,
                    ap.code mnth,
                    (
                        (
                        SELECT sum(earningjson.value::float) 
                        FROM
                            (
                                SELECT * 
                                FROM
                                    (
                                        SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json 
                                        FROM employee_payslip_data epd 
                                        WHERE epd.employee_id = eppd.employee_id AND epd.status = 'Approved' AND epd.fiscalperiod_id = eppd.fiscalperiod_id 
                                    )
                                    final_subquery 
                            )
                            final_query 
                            CROSS JOIN json_each_text(earnings_data) earningjson) - (
                                SELECT SUM(deductionjson.value::float) 
                                FROM
                                    (
                                        SELECT * 
                                        FROM
                                            (
                                                SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json 
                                                FROM employee_payslip_data epd 
                                                WHERE epd.employee_id = eppd.employee_id AND epd.""" + join_query + """ AND epd.fiscalperiod_id = eppd.fiscalperiod_id 
                                            )
                                            final_subquery 
                                    )
                                    final_query 
                                    cross join json_each_text(deductions_data) deductionjson
                            )
                    )
                    net_pay, (eppd.earnings_data::jsonb || eppd.deductions_data::jsonb) ::text as comp_data, epp.employee_internal_id, ap.date_start as period_start_date
                FROM employee_profile epp 
                RIGHT JOIN employee_payslip_data eppd ON epp.id = eppd.employee_id AND eppd.""" + join_query + """ 
                LEFT JOIN account_period ap ON ap.id = eppd.fiscalperiod_id 
                WHERE 1 = 1 """ + where_query + """ 
                ORDER BY ap.id, epp.employee_internal_id ASC, period_start_date) final_query 

                UNION ALL 

                SELECT emp_name, bank_acc_num, bank_name, ifsc_code, mnth, SUM(amount), json_build_object('TDS',SUM(tds_amount))::text, employee_internal_id, period_start_date
                FROM (
                    SELECT (CASE WHEN rep.id is not null THEN NULLIF(CONCAT_WS(' ',rep.first_name, rep.middle_name, rep.last_name),'') ELSE 'Paid By Company' END) as emp_name,
                    COALESCE((CASE WHEN rep.id is not null THEN rep.bank_account_number ELSE  rrp.bank_account_number END),'') as bank_acc_num,
                    COALESCE((CASE WHEN rep.id is not null THEN rep.bank_name ELSE rrp.bank_name END),'') as bank_name,
                    COALESCE((CASE WHEN rep.id is not null THEN rep.ifsc_code ELSE rrp.ifsc_code END),'') as ifsc_code,
                    rap.name as mnth, erd.total_amount as amount, erd.tds_amount as tds_amount,
                    COALESCE((CASE WHEN rep.id is not null THEN COALESCE(rep.employee_internal_id, 'XPNULL') ELSE rrp.name END),'') as employee_internal_id,
                    COALESCE((CASE WHEN erd.is_rent = 'true' THEN 'Rent' ELSE 'Reimbursement' END),'') as narration, rap.date_start as period_start_date
                    FROM employee_reimbursement_details erd
                    LEFT JOIN employee_profile rep ON rep.id = erd.employee_id
                    LEFT JOIN account_period rap ON """ + where_query2 + """
                    LEFT JOIN res_partner as rrp ON rrp.gst_number = erd.customer_gst_number
                    WHERE erd.status = 'Approved' and erd.payment_status = 'Initiated' AND erd.company_id = {0}
                    -- AND rap.date_start <= erd.invoice_date AND rap.date_stop >= erd.invoice_date
                    ORDER BY 5, 7, 8
                ) finall_queryy GROUP BY emp_name, bank_acc_num, bank_name, ifsc_code, mnth, employee_internal_id, period_start_date
            )
            SELECT emp_name, emp_acc_num, emp_bnk_name, emp_ifsc_code, mnth, net_pay, comp_data, employee_internal_id 
            FROM tab 

            UNION ALL

            SELECT '', '', '', '', tab.mnth, SUM(net_pay), ss.dataj::text, 'zmonthtotalz' 
            FROM tab 
            JOIN
                (
                    SELECT json_object_agg(key, sum) dataj, mnth 
                    FROM
                        (
                            SELECT key, sum(value::float), tab.mnth 
                            FROM tab 
                            CROSS JOIN json_each_text(tab.comp_data::json) 
                            GROUP BY key, tab.mnth 
                        ) s 
                    GROUP BY mnth
                ) ss ON ss.mnth = tab.mnth 
            GROUP BY tab.mnth, ss.dataj::text

            UNION ALL

            SELECT '', '', '', '', 'zzzz', SUM(net_pay),
                (
                    SELECT json_object_agg(key, sum) 
                    FROM
                        (
                            SELECT DISTINCT
                                key,
                                sum(value::float),
                                epc.sequence 
                            FROM tab 
                            CROSS JOIN json_each_text(tab.comp_data::json) 
                            JOIN payslip_components epc ON epc.name = key 
                            WHERE epc.company_id = {0}
                            GROUP BY key, epc.sequence 
                            ORDER BY epc.sequence 
                        ) s
                ) ::text, 'zztotalz' 
            FROM tab 
            ORDER BY 5, 8
        """.format(self.env.user.company_id.id)
        # logging.info(query)
        cr.execute(query)
        employee_export_data = cr.fetchall()
        file_data = BytesIO()
        wbk = xlsxwriter.Workbook(file_data)
        sheet1 = wbk.add_worksheet("Employee TDS Details")

        sheet1.show_grid = False

        headers_style_dict_center = {'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        normal_dict = {'text_wrap': True, 'valign': 'vleft', 'border': 1}
        number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1}
        merge_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'border': 1, 'bold': True}
        merge_number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1, 'bold': True}

        header_format = wbk.add_format(headers_style_dict_center)
        normal_style = wbk.add_format(normal_dict)
        number_style = wbk.add_format(number_dict)
        merge_style = wbk.add_format(merge_dict)
        merge_number_style = wbk.add_format(merge_number_dict)

        number_style.num_format = '##,##,##,##,##,###0.00'
        merge_number_style.num_format = '##,##,##,##,##,###0.00'

        sheet1.set_column(0, 0, 25)
        sheet1.set_column(1, 1, 20)
        sheet1.set_column(2, 2, 20)
        sheet1.set_column(3, 3, 25)
        sheet1.set_column(4, 4, 20)
        sheet1.set_column(5, 6, 20)
        sheet1.set_column(7, 9 + len(payslip_components), 25)
        s3 = 0

        sheet1.write(s3, 0, "Employee Name", header_format)
        sheet1.write(s3, 1, "Bank Account Number", header_format)
        sheet1.write(s3, 2, "Bank Name", header_format)
        sheet1.write(s3, 3, "IFSC Code", header_format)
        sheet1.write(s3, 4, "Month/Year", header_format)
        sheet1.write(s3, 5, "Net Pay", header_format)

        col_num = 6
        for component in payslip_components:
            sheet1.write(s3, col_num, component[0], header_format)
            col_num += 1

        s3 = s3 + 1

        for emp_data in employee_export_data:
            val_num = 6
            if emp_data[0]:
                sheet1.write(s3, 0, emp_data[0], normal_style)
                sheet1.write(s3, 1, emp_data[1], normal_style)
                sheet1.write(s3, 2, emp_data[2], normal_style)
                sheet1.write(s3, 3, emp_data[3], normal_style)
                sheet1.write(s3, 4, emp_data[4], normal_style)
                sheet1.write(s3, 5, emp_data[5], normal_style)
                for component in payslip_components:
                    if emp_data[6] and component[0] in emp_data[6]:
                        component_data = json.loads(emp_data[6])
                        sheet1.write(s3, val_num, component_data[component[0]], number_style)
                    else:
                        sheet1.write(s3, val_num, 0, number_style)
                    val_num += 1
            elif emp_data[1] == 'zmonthtotalz':
                sheet1.merge_range(s3, 0, s3, 4, 'Total for month - ' + emp_data[4], merge_style)
                sheet1.write(s3, 5, emp_data[5], merge_number_style)
                for component in payslip_components:
                    if emp_data[6] and component[0] in emp_data[6]:
                        component_data = json.loads(emp_data[6])
                        sheet1.write(s3, val_num, component_data[component[0]], merge_number_style)
                    else:
                        sheet1.write(s3, val_num, 0, merge_number_style)
                    val_num += 1
            else:
                sheet1.merge_range(s3, 0, s3, 4, 'Net Total', merge_style)
                sheet1.write(s3, 5, emp_data[5], merge_number_style)
                for component in payslip_components:
                    if emp_data[6] and component[0] in emp_data[6]:
                        component_data = json.loads(emp_data[6])
                        sheet1.write(s3, val_num, component_data[component[0]], merge_number_style)
                    else:
                        sheet1.write(s3, val_num, 0, merge_number_style)
                    val_num += 1
            s3 = s3 + 1

        wbk.close()
        out = base64.encodestring(file_data.getvalue())
        return {'filecontent': out, 'filename': "Employee TDS Details Export.xlsx"}

    @api.model
    def download_employee_bulk_update_template(self):
        cr = self._cr
        file_data = BytesIO()
        wbk = xlsxwriter.Workbook(file_data, {'default_date_format': 'dd/mm/yyyy'})
        sheet1 = wbk.add_worksheet("Employee Details")
        sheet1.show_grid = False
        headers_style_dict_center = {'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        normal_no_border_dict = {'border': 0, 'text_wrap': True, 'valign': 'vleft'}
        number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 0}

        header_format = wbk.add_format(headers_style_dict_center)
        normal_style = wbk.add_format(normal_no_border_dict)
        number_style = wbk.add_format(number_dict)

        number_style.num_format = '##,##,##,##,##,###0.00'

        col_start = 0

        sheet1.write(col_start, 0, "Employee Internal ID", header_format)
        sheet1.write(col_start, 1, "Employee Name", header_format)
        sheet1.write(col_start, 2, "PF Account Number", header_format)
        sheet1.write(col_start, 3, "Universal Account Number", header_format)

        col_start += 1
        cr.execute("""SELECT employee_internal_id, CONCAT_WS(' ',first_name, middle_name, last_name), COALESCE(pf_account_number, ''), COALESCE(universal_account_number, '')
        FROM employee_profile WHERE is_active = true
        ORDER BY employee_internal_id ASC;""")

        employee_details = cr.fetchall()
        for employee_detail in employee_details:
            sheet1.write(col_start, 0, employee_detail[0], normal_style)
            sheet1.write(col_start, 1, employee_detail[1], normal_style)
            sheet1.write(col_start, 2, employee_detail[2], normal_style)
            sheet1.write(col_start, 3, employee_detail[3], normal_style)
            col_start += 1

        sheet1.set_column(0, 4, 25)

        wbk.close()
        out = file_data.getvalue()
        return base64.encodestring(out)

    @api.model
    def import_bulk_employee_details(self, data):
        cr = self._cr
        cr.execute("""SELECT field_description, name, ttype  FROM ir_model_fields 
        WHERE model_id = (SELECT id FROM ir_model WHERE model = 'employee.profile')
        AND ttype not in ('one2many', 'many2many', 'many2one');""")
        fields_data = cr.dictfetchall()
        headings_data = {}
        for item in fields_data:
            headings_data[item['field_description']] = item
        try:
            excel_file = base64.decodebytes(bytes(data['zipObj'], 'utf-8'))  # base64.decodebytes(self.import_data)
            wbk = xlrd.open_workbook(file_contents=excel_file)
            sheet = wbk.sheet_by_index(0)
            row_length = sheet.nrows
            col_length = sheet.ncols
            headings = [str(cell.value) for cell in sheet.row(0)]
            finalDictlist = []
            for row in range(1, row_length):
                row_data = []
                temp_dict = {}
                for col in range(0, col_length):
                    row_data.append(sheet.cell_value(row, col))
                for i in range(len(headings)):
                    if headings[i] in headings_data:
                        if headings_data[headings[i]]['ttype'] != 'float':
                            temp_row_data = str(row_data[i]).split('.')[0]
                            if headings_data[headings[i]]['ttype'] == 'integer':
                                temp_dict[headings_data[headings[i]]['name']] = int(temp_row_data)
                            else:
                                temp_dict[headings_data[headings[i]]['name']] = temp_row_data
                finalDictlist.append(temp_dict)
            for finalData in finalDictlist:
                if finalData:
                    emp_internal_id = finalData['employee_internal_id']
                    finalData.pop('employee_internal_id')
                    self.env['employee.profile'].search([('employee_internal_id', '=', emp_internal_id.strip())]).write(finalData)
            return True
        except Exception as e:
            logging.info('Error in Bulk import Details')
            logging.info(traceback.format_exc())
            logging.info(e)
            return False

    def download_employee_new_export_file(self, data, yearData={}):
        cr = self._cr
        order_query = """ ORDER BY epp.employee_internal_id ASC """
        where_query = ''
        where_query2 = ''
        join_query = ''
        sal_month = ''
        if yearData:
            if 'fiscalyearid' in yearData and yearData['fiscalyearid'] and 'fiscalperiodid' in yearData and yearData['fiscalperiodid']:
                fiscalyearObj = self.env["account.fiscalyear"].browse(int(yearData['fiscalyearid']))
                fiscalperiodObj = self.env["account.period"].browse(int(yearData['fiscalperiodid']))
                sal_month = datetime.datetime.strptime(str(fiscalperiodObj.date_start.month), '%m').strftime('%B') + "'" + str(fiscalperiodObj.date_start.year)
            if 'fiscalyearid' in yearData and yearData['fiscalyearid']:
                where_query += """ and eppd.fiscalyear_id = {0}""".format(yearData['fiscalyearid'])
            if 'fiscalperiodid' in yearData and yearData['fiscalperiodid']:
                where_query += """ and ap.id = {0}""".format(yearData['fiscalperiodid'])
                where_query2 += """ rap.id = {0}""".format(yearData['fiscalperiodid'])
            else:
                where_query2 += """ rap.id = erd.fiscalperiod_id"""
            if 'data_type' in yearData and yearData['data_type']:
                if yearData['data_type'] == 'Approved':
                    where_query += """ and eppd.status = 'Approved'"""
                    join_query += """status = 'Approved'"""
                else:
                    join_query += """status is not null"""
            else:
                join_query += """status is not null"""
        if data:
            if len(data) == 1:
                where_query += """ and epp.id = {0}""".format(data[0])
            else:
                where_query += """ and epp.id in {0}""".format(tuple(data))
        query = """
                    WITH tab AS (
                        SELECT * FROM (
                        SELECT COALESCE(epp.name_as_per_bank_records,CONCAT_WS(' ',epp.first_name, epp.middle_name, epp.last_name)) emp_name, 
                        COALESCE(eppd.employee_bank_acc_number,epp.bank_account_number,'') emp_acc_num, 
                        COALESCE(eppd.employee_bank_name, epp.bank_name,'') emp_bnk_name, 
                            COALESCE(eppd.employee_bank_ifsc_code, epp.ifsc_code,'') emp_ifsc_code
                        , ap.code mnth, (
                        (select sum(earningjson.value::float)
                        from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json
                        FROM employee_payslip_data epd
                        WHERE epd.employee_id = eppd.employee_id
                        AND epd.""" + join_query + """
                        AND epd.fiscalperiod_id = eppd.fiscalperiod_id
                        ) final_subquery ) final_query
                        cross join json_each_text(earnings_data) earningjson)
                        -
                        (select sum(deductionjson.value::float)
                        from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json
                        FROM employee_payslip_data epd
                        WHERE epd.employee_id = eppd.employee_id
                        AND epd.""" + join_query + """
                        AND epd.fiscalperiod_id = eppd.fiscalperiod_id
                        ) final_subquery ) final_query
                        cross join json_each_text(deductions_data) deductionjson)) net_pay,
                        epp.employee_internal_id, epp.email, CONCAT_WS(' ', epp.mobile_country_code, epp.mobile) as mobile,
                        (SELECT CASE WHEN COUNT(*) > 0 THEN true ELSE false END
                        FROM employee_audit_trail eat
                        WHERE eat.employee_id = epp.id
                        AND eat.last_modified_datetime >= date_trunc('month', now())
                        AND eat.field_description = 'Bank Account Number'
                        ) account_changed, (SELECT bank_account_number
                        FROM res_company WHERE id = epp.company_id) bank_account_number, '' as customer_ref_number, '' as narration
                        FROM employee_profile epp
                        RIGHT JOIN employee_payslip_data eppd ON epp.id = eppd.employee_id AND eppd.""" + join_query + """
                        LEFT JOIN account_period ap ON ap.id = eppd.fiscalperiod_id
                        WHERE 1=1 
                        """ + where_query + """
                        ORDER BY ap.id, epp.employee_internal_id ASC
                        ) final_query
                        UNION ALL 
                        
                        SELECT emp_name, emp_acc_num, bank_name, ifsc_code, mnth, SUM(amount), employee_internal_id,
                        email, mobile, account_changed, bank_account_number, customer_ref_number, narration FROM (
                            SELECT (CASE WHEN rep.id is not null THEN NULLIF(CONCAT_WS(' ',rep.first_name, rep.middle_name, rep.last_name),'') 
                    		--ELSE  'Paid By Company' END) as emp_name,
		                    ELSE CASE WHEN NULLIF(rrp.name_as_per_bank_records,'') is not null THEN rrp.name_as_per_bank_records ELSE 'Paid By Company' END END) as emp_name,
                            COALESCE((CASE WHEN rep.id is not null THEN rep.bank_account_number ELSE  rrp.bank_account_number END),'') as emp_acc_num,
                            COALESCE((CASE WHEN rep.id is not null THEN rep.bank_name ELSE rrp.bank_name END),'') as bank_name,
                            COALESCE((CASE WHEN rep.id is not null THEN rep.ifsc_code ELSE rrp.ifsc_code END),'') as ifsc_code,
                            rap.name as mnth, erd.total_amount - erd.tds_amount as amount,
                            COALESCE((CASE WHEN rep.id is not null THEN COALESCE(rep.employee_internal_id, 'XPNULL') ELSE rrp.name END),'') as employee_internal_id,
                            COALESCE((CASE WHEN rep.id is not null THEN rep.email ELSE rrp.email END),'') as email,
                            COALESCE((CASE WHEN rep.id is not null THEN CONCAT_WS(' ', rep.mobile_country_code, rep.mobile) ELSE rrp.mobile END),'') as mobile,
                            (SELECT CASE WHEN COUNT(*) > 0 THEN true ELSE false END
                                FROM employee_audit_trail eat
                                WHERE eat.employee_id = rep.id
                                AND eat.last_modified_datetime >= date_trunc('month', now())
                                AND eat.field_description = 'Bank Account Number'
                            ) account_changed,
                            (SELECT bank_account_number FROM res_company WHERE id = rep.company_id) bank_account_number,
                            '' as customer_ref_number,
                            COALESCE((CASE WHEN erd.is_rent = 'true' THEN 'Rent' ELSE 'Reimbursement' END),'') as narration
                            FROM employee_reimbursement_details erd
                            LEFT JOIN employee_profile rep ON rep.id = erd.employee_id
                            LEFT JOIN account_period rap ON """ + where_query2 + """
                            LEFT JOIN res_partner as rrp ON rrp.gst_number = erd.customer_gst_number
                            WHERE erd.status = 'Approved' and erd.payment_status = 'Initiated' AND erd.company_id = {0}
                            -- AND rap.date_start <= erd.invoice_date AND rap.date_stop >= erd.invoice_date
                            ORDER BY 5, 7
                        ) finall_queryy GROUP BY emp_name, emp_acc_num, bank_name, ifsc_code, mnth, employee_internal_id, email, 
                        mobile, account_changed, bank_account_number, customer_ref_number, narration
                        
                        )
                        SELECT emp_name, emp_acc_num, emp_bnk_name, emp_ifsc_code, mnth, net_pay, employee_internal_id, email, mobile, account_changed, bank_account_number, customer_ref_number, narration FROM tab
                        UNION ALL
                        SELECT '', '', '','',mnth, SUM(net_pay), 'zmonthtotalz', 'zmonthtotalz', 'zmonthtotalz', false, 'zmonthtotalz', '', 'zmonthtotalz' FROM tab GROUP BY mnth
                        UNION ALL
                        SELECT '', '', '','','zzzz', SUM(net_pay), 'zztotalz', 'zztotalz', 'zztotalz', false, 'zztotalz', '', 'zztotalz' FROM tab 
                        ORDER BY 5,13,7;
                """.format(self.env.user.company_id.id)
        cr.execute(query)
        # logging.info(query)
        employee_export_data = cr.fetchall()
        ref_acc_number = ''
        file_data = BytesIO()
        wbk = xlsxwriter.Workbook(file_data)
        sheet1 = wbk.add_worksheet("Employee Export Data")

        sheet1.show_grid = False

        headers_style_dict_center = {'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        normal_dict = {'text_wrap': True, 'valign': 'vcenter', 'border': 1}
        number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1}
        highlight_normal_dict = {'text_wrap': True, 'valign': 'vcenter', 'border': 1, 'bg_color': '#FFCC99'}
        highlight_number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1, 'bg_color': '#FFCC99'}
        merge_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'border': 1, 'bold': True, 'font_size': 18}
        bank_merge_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'left'}
        bank_bold_merge_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'left', 'bold': True}
        merge_number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1, 'bold': True, 'font_size': 18}

        header_format = wbk.add_format(headers_style_dict_center)
        normal_style = wbk.add_format(normal_dict)
        number_style = wbk.add_format(number_dict)
        highlight_normal_style = wbk.add_format(highlight_normal_dict)
        highlight_number_style = wbk.add_format(highlight_number_dict)
        merge_style = wbk.add_format(merge_dict)
        bank_merge_style = wbk.add_format(bank_merge_dict)
        bank_bold_merge_style = wbk.add_format(bank_bold_merge_dict)
        merge_number_style = wbk.add_format(merge_number_dict)

        number_style.num_format = '##,##,##,##,##,###0.00'
        highlight_number_style.num_format = '##,##,##,##,##,###0.00'
        merge_number_style.num_format = '##,##,##,##,##,###0.00'

        sheet1.set_column(0, 0, 20)
        sheet1.set_column(1, 1, 30)
        sheet1.set_column(2, 2, 20)
        sheet1.set_column(3, 3, 25)
        sheet1.set_column(4, 4, 20)

        if employee_export_data and len(employee_export_data):
            ref_acc_number = employee_export_data[0][11]

        sheet1.write(7, 0, "To", bank_merge_style)
        sheet1.write(8, 0, "The Branch Manager", bank_bold_merge_style)
        sheet1.write(9, 0, "ICICI BANK VELLORE", bank_bold_merge_style)

        sheet1.merge_range(11, 0, 11, 4, "Subject : Salary payment for our employees.", bank_merge_style)
        sheet1.merge_range(12, 0, 12, 4, "Kindly debit our current account '614305010452' and credit the amount as per the below list of beneficiaries.", bank_merge_style)

        s3 = 15
        s5 = 0

        sheet1.write(s3, 0, "S No", header_format)
        sheet1.write(s3, 1, "Beneficiary Name", header_format)
        sheet1.write(s3, 2, "Beneficiary  A/c No.", header_format)
        sheet1.write(s3, 3, "IFSC Code", header_format)
        sheet1.write(s3, 4, "Transaction Amount", header_format)

        s3 = s3 + 1
        s4 = s3
        for emp_data in employee_export_data:
            if emp_data[9]:
                sheet_number_style = highlight_number_style
                sheet_normal_style = highlight_normal_style
            else:
                sheet_number_style = number_style
                sheet_normal_style = normal_style
            if emp_data[0]:
                sheet1.write(s3, 0, '', sheet_normal_style)
                sheet1.write(s3, 1, emp_data[0], sheet_normal_style)
                sheet1.write(s3, 2, emp_data[1], sheet_normal_style)
                sheet1.write(s3, 3, emp_data[3], sheet_normal_style)
                sheet1.write(s3, 4, emp_data[5], sheet_number_style)
            elif emp_data[6] != 'zmonthtotalz':
                sheet1.merge_range(s3, 0, s3, 3, 'Net Total', merge_style)
                sheet1.write_formula(s3, 4, ('{=sum(E%d:E%d)}' % (s4+1, s5)), merge_number_style)
            s3 = s3 + 1
            s5 = s3
        wbk.close()
        out = base64.encodestring(file_data.getvalue())
        return {'filecontent': out, 'filename': "Employee Salary Details Export - New Format.xlsx"}

    def download_employee_export_file(self, data, yearData={}):
        cr = self._cr
        # order_query = """ ORDER BY epp.employee_internal_id ASC """
        where_query = ''
        where_query2 = ''
        join_query = ''
        if yearData:
            if 'fiscalyearid' in yearData and yearData['fiscalyearid']:
                where_query += """ and eppd.fiscalyear_id = {0}""".format(yearData['fiscalyearid'])
            if 'fiscalperiodid' in yearData and yearData['fiscalperiodid']:
                where_query += """ and ap.id = {0}""".format(yearData['fiscalperiodid'])
                where_query2 += """ rap.id = erd.fiscalperiod_id AND rap.id = {0}""".format(yearData['fiscalperiodid'])
            else:
                where_query2 += """ rap.id = erd.fiscalperiod_id"""
            if 'data_type' in yearData and yearData['data_type']:
                if yearData['data_type'] == 'Approved':
                    where_query += """ and eppd.status = 'Approved'"""
                    join_query += """status = 'Approved'"""
                else:
                    join_query += """status is not null"""
            else:
                join_query += """status is not null"""
        if data:
            if len(data) == 1:
                where_query += """ and epp.id = {0}""".format(data[0])
            else:
                where_query += """ and epp.id in {0}""".format(tuple(data))
        query = """
            WITH tab AS (
                SELECT * FROM (
                SELECT COALESCE(epp.name_as_per_bank_records,CONCAT_WS(' ',epp.first_name, epp.middle_name, epp.last_name)) emp_name, 
                COALESCE(eppd.employee_bank_acc_number,epp.bank_account_number,'') emp_acc_num, 
                COALESCE(eppd.employee_bank_name, epp.bank_name,'') emp_bnk_name, 
                    COALESCE(eppd.employee_bank_ifsc_code, epp.ifsc_code,'') emp_ifsc_code
                , ap.code mnth, (
                (select sum(earningjson.value::float)
                from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json
                FROM employee_payslip_data epd
                WHERE epd.employee_id = eppd.employee_id
                AND epd.""" + join_query + """
                AND epd.fiscalperiod_id = eppd.fiscalperiod_id
                ) final_subquery ) final_query
                cross join json_each_text(earnings_data) earningjson)
                -
                (select sum(deductionjson.value::float)
                from (SELECT * FROM(SELECT DISTINCT on (epd.id) epd.deductions_data::json, epd.earnings_data::json
                FROM employee_payslip_data epd
                WHERE epd.employee_id = eppd.employee_id
                AND epd.""" + join_query + """
                AND epd.fiscalperiod_id = eppd.fiscalperiod_id
                ) final_subquery ) final_query
                cross join json_each_text(deductions_data) deductionjson)) net_pay,
                epp.employee_internal_id, 'Salary' as narration
                FROM employee_profile epp
                RIGHT JOIN employee_payslip_data eppd ON epp.id = eppd.employee_id AND eppd.""" + join_query + """
                LEFT JOIN account_period ap ON ap.id = eppd.fiscalperiod_id
                WHERE 1=1 
                """ + where_query + """
                ORDER BY ap.id, epp.employee_internal_id ASC
                ) final_query
                UNION ALL                 
                SELECT emp_name, bank_acc_num, bank_name, ifsc_code, mnth, SUM(amount),  employee_internal_id, narration FROM (
                    SELECT (CASE WHEN rep.id is not null THEN NULLIF(CONCAT_WS(' ',rep.first_name, rep.middle_name, rep.last_name),'') 
                    		--ELSE  'Paid By Company' END) as emp_name,
		                    ELSE CASE WHEN NULLIF(rrp.name_as_per_bank_records,'') is not null THEN rrp.name_as_per_bank_records ELSE 'Paid By Company' END END) as emp_name,
                    COALESCE((CASE WHEN rep.id is not null THEN rep.bank_account_number ELSE  rrp.bank_account_number END),'') as bank_acc_num,
                    COALESCE((CASE WHEN rep.id is not null THEN rep.bank_name ELSE rrp.bank_name END),'') as bank_name,
                    COALESCE((CASE WHEN rep.id is not null THEN rep.ifsc_code ELSE rrp.ifsc_code END),'') as ifsc_code,
                    rap.name as mnth, erd.total_amount-erd.tds_amount as amount,
                    COALESCE((CASE WHEN rep.id is not null THEN COALESCE(rep.employee_internal_id, 'XPNULL') ELSE rrp.name END),'') as employee_internal_id,
                    COALESCE((CASE WHEN erd.is_rent = 'true' THEN 'Rent' ELSE 'Reimbursement' END),'') as narration
                    FROM employee_reimbursement_details erd
                    LEFT JOIN employee_profile rep ON rep.id = erd.employee_id
                    LEFT JOIN account_period rap ON """ + where_query2 + """
                    LEFT JOIN res_partner as rrp ON rrp.gst_number = erd.customer_gst_number
                    WHERE erd.status = 'Approved' and erd.payment_status = 'Initiated' AND erd.company_id = {0}
                    -- AND rap.date_start <= erd.invoice_date AND rap.date_stop >= erd.invoice_date
                    ORDER BY 5, 7
                ) finall_queryy GROUP BY emp_name, bank_acc_num, bank_name, ifsc_code, mnth, employee_internal_id, narration

                )
                SELECT emp_name, emp_acc_num, emp_bnk_name, emp_ifsc_code, mnth, net_pay, employee_internal_id, narration FROM tab
                UNION ALL
                SELECT '', '', '','',mnth, SUM(net_pay), 'zmonthtotalz', 'zmonthtotalz' FROM tab GROUP BY mnth
                UNION ALL
                SELECT '', '', '','','zzzz', SUM(net_pay), 'zztotalz', 'zztotalz' FROM tab 
                ORDER BY 5,8,7;
        """.format(self.env.user.company_id.id)
        cr.execute(query)
        employee_export_data = cr.fetchall()
        file_data = BytesIO()
        wbk = xlsxwriter.Workbook(file_data)
        sheet1 = wbk.add_worksheet("Employee Export Data")

        sheet1.show_grid = False

        headers_style_dict_center = {'border': 1, 'bg_color': '#707070', 'bold': True, 'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'indent': 0, 'font_size': 10, 'font_color': '#ffffff', 'font_name': 'Arial'}
        normal_dict = {'text_wrap': True, 'valign': 'vleft', 'border': 1}
        number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1}
        merge_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'center', 'border': 1, 'bold': True}
        merge_number_dict = {'text_wrap': True, 'valign': 'vcenter', 'align': 'right', 'border': 1, 'bold': True}

        header_format = wbk.add_format(headers_style_dict_center)
        normal_style = wbk.add_format(normal_dict)
        number_style = wbk.add_format(number_dict)
        merge_style = wbk.add_format(merge_dict)
        merge_number_style = wbk.add_format(merge_number_dict)

        number_style.num_format = '##,##,##,##,##,###0.00'
        merge_number_style.num_format = '##,##,##,##,##,###0.00'

        sheet1.set_column(0, 0, 25)
        sheet1.set_column(1, 1, 20)
        sheet1.set_column(2, 2, 20)
        sheet1.set_column(3, 3, 25)
        sheet1.set_column(4, 4, 20)
        sheet1.set_column(5, 7, 20)
        s3 = 0

        sheet1.write(s3, 0, "Employee Name", header_format)
        sheet1.write(s3, 1, "Bank Account Number", header_format)
        sheet1.write(s3, 2, "Bank Name", header_format)
        sheet1.write(s3, 3, "IFSC Code", header_format)
        sheet1.write(s3, 4, "Month/Year", header_format)
        sheet1.write(s3, 5, "Net Pay", header_format)
        sheet1.write(s3, 6, "Type", header_format)
        s3 = s3 + 1

        for emp_data in employee_export_data:
            if emp_data[0]:
                sheet1.write(s3, 0, emp_data[0], normal_style)
                sheet1.write(s3, 1, emp_data[1], normal_style)
                sheet1.write(s3, 2, emp_data[2], normal_style)
                sheet1.write(s3, 3, emp_data[3], normal_style)
                sheet1.write(s3, 4, emp_data[4], normal_style)
                sheet1.write(s3, 5, emp_data[5], number_style)
                sheet1.write(s3, 6, emp_data[7], number_style)
            elif emp_data[1] == 'zmonthtotalz':
                sheet1.merge_range(s3, 0, s3, 4, 'Total for month - ' + emp_data[4], merge_style)
                sheet1.write(s3, 5, emp_data[5], merge_number_style)
                sheet1.write(s3, 6, '', merge_number_style)
            else:
                sheet1.merge_range(s3, 0, s3, 4, 'Net Total', merge_style)
                sheet1.write(s3, 5, emp_data[5], merge_number_style)
                sheet1.write(s3, 6, '', merge_number_style)
            s3 = s3 + 1

        wbk.close()
        out = base64.encodestring(file_data.getvalue())
        return {'filecontent': out, 'filename': "Employee Salary Details Export - Old Format.xlsx"}

    def create_employee_audit_trail(self, ids, vals):
        # cr = self.env.cr
        uid = self.env.uid
        # context = self.env.context
        value_from = False
        value_to = False
        field_description = False

        if isinstance(ids, (int, float, complex)):
            self_obj = self.browse(ids)
        elif isinstance(ids, (tuple, list, dict, set)):
            self_obj = self.browse(ids[0])

        ir_model = self.env['ir.model']
        ir_model_fields = self.env['ir.model.fields']
        employee_audit_trail = self.env['employee.audit.trail']

        model_id = ir_model.search([('model', '=', 'employee.profile')])
        # audit_trail_vals = {}

        for field in vals:
            model_fields_ids = ir_model_fields.search([('model', '=', 'employee.profile'), ('model_id', '=', model_id.id), ('name', '=', field), ('ttype', '!=', 'one2many'), ('ttype', '!=', 'many2many')])
            if model_fields_ids:
                model_fields_obj = ir_model_fields.browse(model_fields_ids[0].id)
                field_description = model_fields_obj.field_description
                ttype = model_fields_obj.ttype
                value_from_obj = eval('self.' + str(field))
                value_from = eval('self.' + str(field))
                if ttype == 'many2one':
                    relation = model_fields_obj.relation
                    if vals[field]:
                        value_to_obj = eval("self.env['" + str(relation) + "'].browse(" + str(vals[field]) + ")")
                        if value_to_obj and relation == 'res.users':
                            if value_from_obj:
                                value_from = str(value_from_obj.name) + "(" + str(value_from_obj.login) + ")"
                            value_to = str(value_to_obj.name) + "(" + str(value_to_obj.login) + ")"
                        elif value_to_obj and relation == 'employee.profile':
                            if value_from_obj:
                                if value_from_obj.middle_name:
                                    value_from = value_from_obj.first_name + ' ' + value_from_obj.middle_name + ' ' + value_from_obj.last_name
                                else:
                                    value_from = value_from_obj.first_name + ' ' + value_from_obj.last_name
                            if value_to_obj:
                                if value_to_obj.middle_name:
                                    value_to = value_to_obj.first_name + ' ' + value_to_obj.middle_name + ' ' + value_to_obj.last_name
                                else:
                                    value_to = value_to_obj.first_name + ' ' + value_to_obj.last_name
                        elif value_to_obj:
                            if value_from_obj:
                                value_from = value_from_obj.name
                            value_to = value_to_obj.name
                        else:
                            value_to = ''
                    else:
                        if relation == 'res.users':
                            if value_from_obj:
                                value_from = str(value_from_obj.name) + "(" + str(value_from_obj.login) + ")"
                            value_to = False
                        else:
                            if value_from_obj:
                                value_from = value_from_obj.name
                            value_to = False
                elif ttype == 'date':
                    if value_from_obj:
                        value_from = value_from.strftime("%d/%m/%Y")
                    if vals[field]:
                        if isinstance(vals[field], str):
                            vals[field] = datetime.datetime.strptime(vals[field], '%Y-%m-%d')
                        value_to = vals[field].strftime("%d/%m/%Y")
                elif ttype == 'datetime':
                    if value_from_obj:
                        # value_from = eval('self.'+str(field))
                        dateutc = pytz.timezone('UTC').localize(value_from)
                        dateeastern = dateutc.astimezone(pytz.timezone('US/Eastern'))
                        value_from = dateeastern.strftime("%d/%m/%Y" + ',%H:%M:%S')
                    if vals[field]:
                        value_to = vals[field]
                        dateutc = pytz.timezone('UTC').localize(value_to)
                        dateeastern = dateutc.astimezone(pytz.timezone('US/Eastern'))
                        value_to = dateeastern.strftime("%d/%m/%Y" + ',%H:%M:%S')
                elif ttype == 'integer':
                    # value_from = eval('self.'+str(field))
                    value_to = int(vals[field] or 0)
                elif ttype == 'float':
                    # value_from = eval('self.'+str(field))
                    value_to = float(vals[field] or 0.0)
                elif ttype != 'binary':
                    # value_from = eval('self.'+str(field))
                    value_to = vals[field]

                user_id = uid
                last_modified_datetime = datetime.datetime.utcnow()
                if field_description != 'Image' and field_description != 'User' and field_description != "User's partner" and 'File' not in field_description:
                    if value_from != value_to:
                        if not ttype == 'boolean':
                            if not value_from:
                                value_from = ''
                            if not value_to:
                                value_to = ''
                        audit_trail_vals = {'employee_id': self_obj.id, 'company_id': self_obj.company_id.id, 'field_description': field_description, 'value_from': value_from, 'value_to': value_to if value_to != False or ttype == 'boolean' else '', 'user_id': user_id, 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', '')}
                        if value_from == '' and value_to == '':
                            pass
                        else:
                            employee_audit_trail.create(audit_trail_vals)
                if 'File' in field_description and ttype != 'binary':
                    if value_from != value_to:
                        self.env['employee.audit.trail'].create({'employee_id': self_obj.id, 'company_id': self_obj.company_id.id, 'field_description': 'Signed Offer Letter has been updated', 'value_from': '', 'value_to': '', 'user_id': user_id, 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', '')})
                value_from = False
                value_to = False
                field_description = False
        return True

    @api.model
    def invite_employee_profile(self, data):
        data['date_of_joining'] = datetime.datetime.strptime(data['date_of_joining'], "%d/%m/%Y")
        data['company_id'] = self.env.user.company_id.id
        biometricMapperObj = None
        attendanceDetailsObj = None
        if 'candidate_id' in data and data['candidate_id']:
            biometricMapperObj = self.env['employee.biometric.mapper'].sudo().search([('candidate_id', '=', int(data['candidate_id']))])
            attendanceDetailsObj = self.env['res.company.employee.attendance.details'].sudo().search([('candidate_id', '=', int(data['candidate_id']))])
        if biometricMapperObj:
            biometricMapperObj.write({'candidate_id': False})
        if attendanceDetailsObj:
            attendanceDetailsObj.write({'candidate_id': False})
        empObj = self.env['employee.profile'].create(data)
        if biometricMapperObj and attendanceDetailsObj and empObj:
            biometricMapperObj.write({'employee_id': empObj.id})
            attendanceDetailsObj.write({'employee_id': empObj.id})
        return {'status': True, 'comment': 'Successfully Invited'}

    @api.model
    def get_employee_dashboard_count(self):
        cr = self._cr
        data = dict()
        data['submitted_leaves_count'] = 0
        data['employee_count'] = 0
        cr.execute("""
            SELECT 
            COUNT(DISTINCT hel.id) FILTER(WHERE hel.status = 'Submitted') as submitted_count
            FROM hr_employee_leave hel 
            JOIN employee_profile  ep ON ep.id = hel.employee_id
            WHERE ep.company_id = {0}
        """.format(self.env.user.company_id.id))
        leaveSubmittedCountData = cr.dictfetchall()
        if leaveSubmittedCountData and leaveSubmittedCountData[0]:
            data['submitted_leaves_count'] = leaveSubmittedCountData[0]['submitted_count']
        cr.execute("""
            SELECT 
            COUNT(DISTINCT hel.id) FILTER(WHERE hel.status in ('Submitted', 'Revoke Submitted')) as submitted_count
            FROM employee_exit_data hel 
            JOIN employee_profile  ep ON ep.id = hel.employee_id
            WHERE ep.company_id = {0}
        """.format(self.env.user.company_id.id))
        exitSubmittedCountData = cr.dictfetchall()
        if exitSubmittedCountData and exitSubmittedCountData[0]:
            data['submitted_exits_count'] = exitSubmittedCountData[0]['submitted_count']
        cr.execute("""
            SELECT COUNT(DISTINCT ep.id) employee_count
            FROM employee_profile ep WHERE ep.company_id = {0} AND is_active = true
        """.format(self.env.user.company_id.id))
        employeeCountData = cr.dictfetchall()
        if employeeCountData and employeeCountData[0]:
            data['employee_count'] = employeeCountData[0]['employee_count']
        return data

    @api.model
    def get_company_documents(self):
        companyDocObj = self.env['company.documents'].with_context(active_test=False).search_read([('active', '=', True), ('company_id', '=', self.env.user.company_id.id)], fields=['name', 'document_file_name', 'id'])
        # for doc in companyDocObj:
        #         doc.update({'document_file_details': {'file_name':doc['document_file_name'],
        #               'file_size': '%.2f'%float((doc['document_file_size']/1000)/1000),
        #               'file_type':doc['document_file_name'].split('.')[-1].lower(),
        #               'model':'company.documents',
        #               'id':int(doc['id'])}})
        return {'status': True, 'data': companyDocObj, 'title': 'Company Documents '}

    @api.model
    def get_important_contacts(self):
        importantContactObj = self.env['company.important.contacts'].with_context(active_test=False).search_read([('active', '=', True)], fields=['name', 'document_file_name', 'id'])
        # for doc in importantContactObj:
        #         doc.update({'document_file_details': {'file_name':doc['document_file_name'],
        #               'file_size': '%.2f'%float((doc['document_file_size']/1000)/1000),
        #               'file_type':doc['document_file_name'].split('.')[-1].lower(),
        #               'model':'candidate.supporting.documents',
        #               'id':int(doc['id'])}})
        return {'status': True, 'data': importantContactObj, 'title': 'Important Contact List'}

    @api.model
    def get_company_holiday_list(self, employee_id):
        cr = self._cr
        today_date = date.today()
        keys = ['date', 'day', 'description']
        employee_work_location = self.env['employee.profile'].sudo().search_read([('id', '=', int(employee_id))], fields=['work_location'])

        logging.info("LOCATION")
        logging.info(employee_work_location)
        employee_work_location = employee_work_location[0] if employee_work_location else []
        if 'work_location' in employee_work_location and employee_work_location['work_location']:
            holiday_header_name = "Holiday List " + str(today_date.year) + " - " + employee_work_location['work_location']
            logging.info("HEADER")
            logging.info(holiday_header_name)
            kkkkk ='''
            SELECT to_char(det.date,'DD/MM/YYYY') as date,to_char(det.date,'Day') as day,det.description  
            FROM holiday_list_details det
            JOIN holiday_list_header head ON head.id = det.holiday_header_id
            WHERE head.start_date = '{0}' AND head.end_date = '{1}' AND head.active = true AND head.location = '{2}' and head.name = '{3}'
            ORDER by det.date asc 
            '''.format(date(today_date.year, 1, 1), date(today_date.today().year, 12, 31), employee_work_location['work_location'], holiday_header_name)

            logging.info("QUERY %s", kkkkk)
            cr.execute('''
            SELECT to_char(det.date,'DD/MM/YYYY') as date,to_char(det.date,'Day') as day,det.description  
            FROM holiday_list_details det
            JOIN holiday_list_header head ON head.id = det.holiday_header_id
            WHERE head.start_date = '{0}' AND head.end_date = '{1}' AND head.active = true AND head.location = '{2}' and head.name = '{3}'
            ORDER by det.date asc 
            '''.format(date(today_date.year, 1, 1), date(today_date.today().year, 12, 31), employee_work_location['work_location'], holiday_header_name))
            data = cr.dictfetchall()
            return {'status': True, 'data': data, 'keys': keys, 'title': 'Holiday List ' + str(today_date.year)}
        else:
            return {'status': False, 'error': 'Please Contact Administrator to add Valid Work Location in "My Profile > Work Information"'}

    @api.model
    def get_todays_employee_birthday_list(self, employee_id):
        cr = self._cr
        is_today_logged_in_user_bday = False
        today_date = date.today()
        # birthday_list = self.env['employee.profile'].sudo().search_read([('is_active','=',True)],fields = ['email','first_name','date_of_birth','user_id'],order = 'date_of_birth desc')
        today_birthday_list = []
        today_birthday_email_list = []

        cr.execute('''
            SELECT id, COALESCE(CONCAT_WS(' ',first_name, middle_name, last_name)) as name, email,
            to_char(CASE 
                WHEN actual_date_of_birth IS NOT NULL
                    THEN actual_date_of_birth ELSE date_of_birth		
            END ,'DD/MM/YYYY') as date_of_birth,
            user_id
            FROM employee_profile 
            WHERE is_active = true
            AND company_id = {1}
            AND(
                (actual_date_of_birth is not NULL 
                AND extract(month from actual_date_of_birth) = extract(month from (now() at time zone '{2}')::date) 
                AND extract(day from actual_date_of_birth) = extract(day from (now() at time zone '{2}')::date))
                
                OR(extract(month from date_of_birth) = extract(month from (now() at time zone '{2}')::date) 
                AND extract(day from date_of_birth) = extract(day from (now() at time zone '{2}')::date))
            )
        '''.format(self.env.user.id, self.env.user.company_id.id, self.env.user.partner_id.tz))
        birthday_list = cr.dictfetchall()
        for bdays in birthday_list:
            if 'date_of_birth' in bdays and bdays['date_of_birth']:
                dob = datetime.datetime.strptime(bdays['date_of_birth'], '%d/%m/%Y')
                if dob.day == today_date.day and dob.month == today_date.month:
                    if bdays['user_id'] == self.env.user.id:
                        is_today_logged_in_user_bday = True
                    else:
                        today_birthday_list.append(bdays)
                    if 'email' in bdays and bdays['email']:
                        today_birthday_email_list.append(bdays['email'])  # if dob.day > today_date.day and (dob.month == today_date.month or dob.month > today_date.month):  #     if bdays['user_id'][0] != self.env.user.id:  #         bdays.update({'bday_days_count': (date(today_date.year,dob.month,dob.day) - today_date).days})  #         upcoming_birthday_list.append(bdays)
        cr.execute('''
            select id ,COALESCE(concat_ws(' ', first_name, middle_name, last_name),'') as name, user_id,
            CASE WHEN actual_date_of_birth is not NULL 
                THEN CASE WHEN make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from actual_date_of_birth)::int, extract(day from actual_date_of_birth)::int) - (now() at time zone '{2}')::date > 0 
                        THEN make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from actual_date_of_birth)::int, extract(day from actual_date_of_birth)::int)
                        ELSE make_date(extract(year from (now() at time zone '{2}')::date + INTERVAL '1 year')::int, extract(month from actual_date_of_birth)::int, extract(day from actual_date_of_birth)::int)
                    END
                ELSE CASE WHEN make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_birth)::int, extract(day from date_of_birth)::int) - (now() at time zone '{2}')::date > 0 
                        THEN make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_birth)::int, extract(day from date_of_birth)::int)
                        ELSE make_date(extract(year from (now() at time zone '{2}')::date + INTERVAL '1 year')::int, extract(month from date_of_birth)::int, extract(day from date_of_birth)::int)
              END 
            END as birthday,
            CASE WHEN actual_date_of_birth is not NULL 
                THEN CASE WHEN make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from actual_date_of_birth)::int, extract(day from actual_date_of_birth)::int) - (now() at time zone '{2}')::date > 0 
                        THEN make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from actual_date_of_birth)::int, extract(day from actual_date_of_birth)::int) - (now() at time zone '{2}')::date
                        ELSE make_date(extract(year from (now() at time zone '{2}')::date + INTERVAL '1 year')::int, extract(month from actual_date_of_birth)::int, extract(day from actual_date_of_birth)::int) - (now() at time zone '{2}')::date
                    END
                ELSE CASE WHEN make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_birth)::int, extract(day from date_of_birth)::int) - (now() at time zone '{2}')::date > 0 
                        THEN make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_birth)::int, extract(day from date_of_birth)::int) - (now() at time zone '{2}')::date
                        ELSE make_date(extract(year from (now() at time zone '{2}')::date + INTERVAL '1 year')::int, extract(month from date_of_birth)::int, extract(day from date_of_birth)::int) - (now() at time zone '{2}')::date
                    END
            END as bday_days_count
            FROM employee_profile
            WHERE user_id != {0}
            AND is_active = true
            AND company_id= {1}
            ORDER BY bday_days_count
            LIMIT 3
        '''.format(self.env.user.id, self.env.user.company_id.id, self.env.user.partner_id.tz))
        upcoming_birthday_list = cr.dictfetchall()
        # if upcoming_birthday_list:
        #     upcoming_birthday_list = sorted(upcoming_birthday_list,key=itemgetter('bday_days_count'))
        #     if len(upcoming_birthday_list) > 3:
        #         upcoming_birthday_list = upcoming_birthday_list[:3]
        return [{'is_today_logged_in_user_bday': is_today_logged_in_user_bday, 'today_birthday_list': today_birthday_list, 'today_birthday_email_list': today_birthday_email_list, 'upcoming_birthday_list': upcoming_birthday_list}]

    @api.model
    def get_todays_work_anniversary(self, employee_id):
        cr = self._cr
        is_today_logged_in_user_work_anniversary = False

        query = '''
            SELECT user_id, id, COALESCE(concat_ws(' ', first_name, middle_name, last_name),'') as name, email,
            to_char(date_of_joining,'DD/MM/YYYY')
              AS date_of_joining, user_id, (make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_joining)::int, extract(day from date_of_joining)::int) - (now() at time zone '{2}')::date) as days_count,
              (extract(year from ((now() at time zone '{2}')::date+(make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_joining)::int, extract(day from date_of_joining)::int) - (now() at time zone '{2}')::date)))::int - extract(year from date_of_joining)::int)::int as years_in_xploria
              -- CASE
              --   WHEN user_id = {0} THEN True
              --   ELSE FALSE
              -- END
              -- AS is_today_logged_in_user_bday
            FROM employee_profile,
            make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_joining)::int, extract(day from date_of_joining)::int) as dob2
            WHERE is_active = true
            AND company_id = {1} AND date_of_joining != (now() at time zone 'Asia/Calcutta')::date 
            --AND user_id != {0}
            AND (make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_joining)::int, extract(day from date_of_joining)::int) - (now() at time zone '{2}')::date) = 0
            ORDER BY date_of_joining
        '''.format(self.env.user.id, self.env.user.company_id.id, self.env.user.partner_id.tz)
        cr.execute(query)
        work_anv_list = cr.dictfetchall()

        for i in range(len(work_anv_list)):
            if work_anv_list[i]['user_id'] == self.env.user.id:
                is_today_logged_in_user_work_anniversary = True
                work_anv_list.pop(i)
                break
        work_anv_email_list = [x['email'] for x in work_anv_list]

        cr.execute('''
            SELECT id, COALESCE(concat_ws(' ', first_name, middle_name, last_name),'') as name,
            CASE
                WHEN doj2 < (now() at time zone '{2}')::date THEN doj2 + interval '1 year'
                ELSE doj2
              END 
              AS anniversary, user_id, (make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_joining)::int, extract(day from date_of_joining)::int) - (now() at time zone '{2}')::date) as bday_days_count,              
            (extract(year from ((now() at time zone '{2}')::date+(make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_joining)::int, extract(day from date_of_joining)::int) - (now() at time zone '{2}')::date)))::int - extract(year from date_of_joining)::int)::int as years_in_xploria
            FROM employee_profile,
            make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_joining)::int, extract(day from date_of_joining)::int) as doj2
            WHERE is_active = true
            AND user_id != {0}
            AND company_id = {1} AND date_of_joining != (now() at time zone '{2}')::date 
            AND (make_date(extract(year from (now() at time zone '{2}')::date)::int, extract(month from date_of_joining)::int, extract(day from date_of_joining)::int) - (now() at time zone '{2}')::date) > 0
            ORDER BY anniversary
            LIMIT 3
        '''.format(self.env.user.id, self.env.user.company_id.id, self.env.user.partner_id.tz))
        upcoming_work_anniversary_list = cr.dictfetchall()
        if work_anv_list and len(upcoming_work_anniversary_list) >= 2:
            upcoming_work_anniversary_list = upcoming_work_anniversary_list[0:2]
        return {'is_today_employee_work_anniversary': is_today_logged_in_user_work_anniversary,
                'today_work_anniversary_list': work_anv_list,
                'work_anv_email_list': work_anv_email_list,
                'upcoming_work_anniversary_list': upcoming_work_anniversary_list}

    @api.model
    def get_all_events_gallery(self):
        data = dict()
        data['event_gallery'] = []
        event_header_obj = self.env['event.header'].search_read([('is_active', '=', True)], fields=['id', 'name'], limit=15, order="date desc")
        if event_header_obj:
            for event_header_id in event_header_obj:
                event_header_id.update({'event_details_data': self.env['event.details'].search_read([('event_header_id', '=', event_header_id['id'])], limit=1, fields=['id', 'image_256'])})
            data['event_gallery'] = event_header_obj
        return data

    @api.model
    def get_employee_overview_dashboard_data(self, employee_profile_id):
        cr = self._cr
        data = {}
        employee_id = self.env['employee.profile'].search([('user_id', '=', self.env.user.id)]).id
        data['employee_profile_id'] = employee_id
        data['employee_overview_profile'] = []
        data['employee_birthday_wish_details'] = []
        data['company_announcements'] = []
        data['employee_leave_details'] = []
        data['employee_holiday_list'] = []
        # data['quotes_details'] = {}
        data['company_documents'] = []
        data['event_gallery'] = []

        # cr.execute('select name as q,author as a from quotes_details order by random() limit 1')
        # quotesJson = cr.dictfetchall()  # requests.get("https://zenquotes.io/api/random").json()
        # data['quotes_details'].update({'quotes': quotesJson[0]['q'] if quotesJson and quotesJson[0] and 'q' in quotesJson[0] and quotesJson[0]['q'] else 'Success is measured in steps not miles'})
        # data['quotes_details'].update({'quotes_author': quotesJson[0]['a'] if quotesJson and quotesJson[0] and 'a' in quotesJson[0] and quotesJson[0]['a'] else ''})

        if employee_id:
            employee_profile_obj = self.env['employee.profile'].search_read([('id', '=', employee_id)], fields=[])
            employee_profile_obj = employee_profile_obj[0]
            data['employee_profile_obj'] = employee_profile_obj
            cr.execute("""SELECT 
                CONCAT_WS(' ', first_name, last_name) nname, relationship, is_emergency_contact, contact_number
                FROM employee_family_details
                WHERE employee_id = {0}""".format(int(employee_id)))
            data['employee_family_members'] = cr.fetchall()
            cr.execute('''
                SELECT 
                COUNT(DISTINCT hel.id) FILTER(WHERE hel.status in ('Submitted','Approved','Rejected')) as submitted_count,
                COUNT(DISTINCT hel.id) FILTER(WHERE hel.status in ('Submitted')) as pending_approval_count,
                COUNT(DISTINCT hel.id) FILTER(WHERE hel.status in ('Approved')) as approved_count,
                COUNT(DISTINCT hel.id) FILTER(WHERE hel.status in ('Rejected')) as rejected_count                              
                FROM hr_employee_leave hel 
                JOIN employee_profile  ep ON ep.id = hel.employee_id
                WHERE ep.id = {0} AND hel.company_id = {1}'''.format(int(employee_id), self.env.user.company_id.id))
            employee_leave_details = cr.dictfetchall()
            data['employee_leave_details'] = employee_leave_details[0] if employee_leave_details else []
            if 'work_location' in employee_profile_obj and employee_profile_obj['work_location']:
                holiday_header_name = "Holiday List " + str(date.today().year) + " - " + employee_profile_obj['work_location']
                cr.execute('''
                    SELECT det.id,to_char(det.date,'DD/MM/YYYY') as date,to_char(det.date,'Day') as day,det.description  
                    FROM holiday_list_details det
                    JOIN holiday_list_header head ON head.id = det.holiday_header_id
                    WHERE head.start_date = '{0}' AND head.end_date = '{1}' AND head.location = '{2}' and head.name = '{3}'
                    AND det.date > now() AND head.active = true and det.active = true
                    AND head.company_id = {4}
                    ORDER by det.date asc LIMIT 6
                '''.format(date(date.today().year, 1, 1), date(date.today().year, 12, 31), employee_profile_obj['work_location'], holiday_header_name, self.env.user.company_id.id))
                data['employee_holiday_list'] = cr.dictfetchall()
            data['company_announcements'] = self.env['company.announcement.messages'].search_read([], fields=['description', 'hash_tags'], order='create_date desc')
            data['employee_birthday_wish_details'] = self.get_todays_employee_birthday_list(employee_id)
            data['employee_work_anniversary_details'] = self.get_todays_work_anniversary(employee_id)
            data['company_documents'] = self.env['company.documents'].with_context(active_test=False).search_read([('active', '=', True), ('company_id', '=', self.env.user.company_id.id)], fields=['name', 'document_file_name', 'id'])
            event_header_obj = self.env['event.header'].search_read([('is_active', '=', True)], fields=['id', 'name'], limit=5, order="date desc")
            for event_header_id in event_header_obj:
                event_header_id.update({'event_details_data': self.env['event.details'].search_read([('event_header_id', '=', event_header_id['id'])], limit=1, fields=['id', 'image_256'])})
            data['event_gallery'] = event_header_obj
        return data

    @api.model
    def get_employee_details(self, ip_data=None):
        cr = self._cr
        data = dict()
        data['employee_profile_obj'] = []
        data['employee_family_members'] = []
        data['employee_education_details'] = []
        data['employee_employment_details'] = []
        data['is_resume_uploaded'] = False
        # user_company_id = self.env.user.company_id.id
        if 'is_employee' in ip_data and ip_data['is_employee']:
            cr.execute(""" SELECT id FROM employee_profile WHERE user_id = {0} """.format(self.env.user.id))
            employee_profile_id = cr.fetchone()
            employee_profile_id = employee_profile_id[0] if employee_profile_id else False
        else:
            employee_profile_id = ip_data.get('employee_profile_id', False)
        if employee_profile_id:
            if self.check_employee_access(employee_profile_id):
                employee_profile_obj = self.env['employee.profile'].search_read([('id', '=', employee_profile_id)])
                employee_profile_obj = employee_profile_obj[0]
                data['employee_profile_obj'] = employee_profile_obj
                cr.execute("""SELECT 
                    CONCAT(
                    COALESCE((final_query.age)::int/365,0), ' Year(s) ',
                    MOD(COALESCE(final_query.months,0)::int,12), ' Month(s) '
                    ) past_exp, 
                    CONCAT(
                    ((now() at time zone '{1}')::date-ep.date_of_joining)::int/365, ' Year(s) ',
                    MOD(((EXTRACT(YEAR FROM (now() at time zone '{1}')::date) - EXTRACT(YEAR FROM ep.date_of_joining)) * 12 
                    + EXTRACT(MONTH FROM (now() at time zone '{1}')::date) - EXTRACT(MONTH FROM ep.date_of_joining))::int,12), ' Month(s) '
                    ) current_exp, 
                    CONCAT(
                    ((COALESCE(final_query.months,0) + (EXTRACT(YEAR FROM (now() at time zone '{1}')::date) - EXTRACT(YEAR FROM ep.date_of_joining)) * 12 
                    + EXTRACT(MONTH FROM (now() at time zone '{1}')::date) - EXTRACT(MONTH FROM ep.date_of_joining))::int/12)::int::text, ' Year(s) ',
                        
                    MOD((COALESCE(final_query.months,0) + (EXTRACT(YEAR FROM (now() at time zone '{1}')::date) - EXTRACT(YEAR FROM ep.date_of_joining)) * 12 
                    + EXTRACT(MONTH FROM (now() at time zone '{1}')::date) - EXTRACT(MONTH FROM ep.date_of_joining))::int,12)::int::text , ' Month(s) ' 
                    ) total_exp
                    FROM 
                    (SELECT SUM(end_date-start_date) as age, SUM((EXTRACT(YEAR FROM end_date) - EXTRACT(YEAR FROM start_date)) * 12 
                    + EXTRACT(MONTH FROM end_date) - EXTRACT(MONTH FROM start_date)) as months, employee_id
                    FROM employee_employment_details
                    GROUP BY employee_id)final_query
                    RIGHT JOIN employee_profile ep ON ep.id = final_query.employee_id
                    WHERE ep.id = {0}
                """.format(int(employee_profile_id), self.env.user.partner_id.tz))
                emp_tot_exp = cr.fetchone()
                if emp_tot_exp:
                    data['employee_profile_obj']['emp_tot_exp'] = emp_tot_exp[2]
                    data['employee_profile_obj']['emp_past_exp'] = emp_tot_exp[0]
                    data['employee_profile_obj']['emp_current_exp'] = emp_tot_exp[1]
                data['employee_family_members'] = self.env['employee.family.details'].search_read([('employee_id', '=', int(employee_profile_id))])
                data['employee_education_details'] = self.env['employee.education.details'].search_read([('employee_id', '=', int(employee_profile_id))], order='year_of_passing desc', fields=['education_certificate_file_name', 'education_certificate_file_size', 'education_document_file_name', 'education_document_file_size', 'id', 'employee_id', 'institute_name', 'degree', 'specialization', 'marks_obtained', 'university_name', 'education_type', 'year_of_passing', 'from_date', 'to_date'])
                data['employee_employment_details'] = self.env['employee.employment.details'].search_read([('employee_id', '=', int(employee_profile_id))], order='end_date desc', fields=['id', 'employee_id', 'job_title', 'organisation_name', 'years_of_experience', 'start_date', 'end_date', 'employment_status', 'reason_leaving', 'offer_letter_file_name', 'offer_letter_file_size', 'service_letter_file_name', 'service_letter_file_size', 'is_last_company', 'work_location', 'payslip_ids'])
                employee_identity_data = self.env['employee.identity.information'].search_read([('employee_id', '=', int(employee_profile_id))], ['id', 'employee_id', 'document_type', 'name_on_document', 'document_file_name', 'document_file_size', 'document_number', 'document_file_number', 'create_date'])
                sorting_list = ['Aadhaar', 'PAN', 'Driving License', 'EPFO', 'Passport', 'Current Address Proof Document']
                data['employee_identity_data'] = sorted(employee_identity_data, key=lambda i: sorting_list.index(i['document_type']))
                for member in data['employee_family_members']:
                    if 'contact_number' in member and member['contact_number']:
                        is_mobile_country_code_exist = member['contact_number'].split(' ')
                        if not (len(is_mobile_country_code_exist) > 1 and [i for i in is_mobile_country_code_exist if '+' in i]) and member['contact_number'].strip() != "+91":
                            member['contact_number'] = '+91 ' + member['contact_number']
                    if not member['contact_number']:
                        member['contact_number'] = '+91'
                    if member['date_of_birth']:
                        member['date_of_birth'] = member['date_of_birth'].strftime("%d/%m/%Y")
                resumeDocTypeID = self.env['document.type'].search([('name', '=', 'Resume')]).id
                empSupportingDocObj = self.env['employee.supporting.documents'].search_read([('employee_id', '=', int(employee_profile_id))], fields=['document_file_name', 'document_type_id', 'id'])
                for empDoc in empSupportingDocObj:
                    document_type_id = empDoc['document_type_id'][0] if empDoc['document_type_id'] else False
                    if document_type_id == resumeDocTypeID:
                        data['is_resume_uploaded'] = True
                # if data['is_resume_uploaded']:
                #     data['is_resume_uploaded'] = True
                return data
            else:
                data['has_access'] = False
                return data
        return data

    @api.model
    def get_employee_supporting_document_details(self, data):
        employee_profile_id = data['employee_id']
        employee_supporting_documents = []
        if employee_profile_id:
            resumeDocTypeID = self.env['document.type'].search([('name', '=', 'Resume')]).id
            employee_supporting_documents = self.env['employee.supporting.documents'].search_read([('employee_id', '=', int(employee_profile_id))], fields=['document_file_name', 'document_type_id', 'employee_id', 'id'])
            for doc in employee_supporting_documents:
                document_type_id = doc['document_type_id'][0] if doc['document_type_id'] else False
                if document_type_id == resumeDocTypeID:
                    doc.update({'is_resume_uploaded': True})  # doc.update({'document_file_details': {'file_name':doc['document_file_name'],  #       'file_size': '%.2f'%float((doc['document_file_size']/1000)/1000),  #       'file_type':doc['document_file_name'].split('.')[-1].lower(),  #       'model':'employee.supporting.documents',  #       'id':int(doc['id'])}})
        return employee_supporting_documents

    @api.model
    def check_employee_access(self, empId):
        try:
            self.env['employee.profile'].browse(empId).check_access_rule('read')
            return True
        except Exception as e:
            logging.info(e)
            return False

    @api.model
    def get_employee_image(self, employee_id):
        if employee_id:
            employee_img_obj = self.env['employee.profile'].search_read([('id', '=', int(employee_id))], ['id', 'image', 'image_name'])
            if employee_img_obj:
                employee_img_obj = employee_img_obj[0]
            return employee_img_obj
        return False

    @api.model
    def get_document_file_data(self, data):
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.profile'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', data['doc_name'])], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}


class employee_family_details(models.Model):
    _name = "employee.family.details"
    _description = "Employee Family Details"
    _rec_name = "first_name"

    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    first_name = fields.Char("Family Member First Name")
    last_name = fields.Char("Family Member Last Name")
    relationship = fields.Selection(RELATIONSHIP, "Relationship", index=True)
    date_of_birth = fields.Date("Date Of Birth")
    contact_number = fields.Char("Family Member Contact Number")
    is_emergency_contact = fields.Boolean("Emergency Contact")
    age = fields.Integer("Age")

    @api.model
    def create(self, vals):
        if 'contact_number' not in vals:
            vals['contact_number'] = '+91 '
        if 'date_of_birth' in vals:
            if not vals['date_of_birth']:
                vals.pop('date_of_birth')
        if 'date_of_birth' in vals:
            if 'age' not in vals:
                vals['age'] = self.env['employee.profile'].calculate_age(datetime.datetime.strptime(vals['date_of_birth'], '%Y-%m-%d'))
        res = super(employee_family_details, self).create(vals)
        return res

    def write(self, vals):
        if 'date_of_birth' in vals:
            if not vals['date_of_birth']:
                vals['date_of_birth'] = None
        return super(employee_family_details, self).write(vals)


class employee_education_details(models.Model):
    _name = 'employee.education.details'
    _description = "Employee Education Details"
    _rec_name = 'institute_name'

    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    institute_name = fields.Char(string='Institute Name', index=True)
    university_name = fields.Char(string='University Name')
    degree = fields.Char('Degree', index=True)
    specialization = fields.Char('Specialization', index=True)
    education_type = fields.Selection(EDUCATION_TYPE, "Education Type")
    marks_obtained = fields.Char("Marks Obtained")
    from_date = fields.Char("From Date")
    to_date = fields.Char("To Date")
    year_of_passing = fields.Char("Year Of Passing")
    education_document_file = fields.Binary("Degree Document File")
    education_document_file_name = fields.Char("Degree Document File Name")
    education_document_file_size = fields.Integer("Degree Document File Size")

    education_certificate_file = fields.Binary("Degree Certificate File")
    education_certificate_file_name = fields.Char("Degree Certificate File Name")
    education_certificate_file_size = fields.Integer("Degree Certificate File Size")

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        if fields and 'education_type' not in fields:
            fields.append('education_type')
        result = super(employee_education_details, self).read(fields=fields, load=load)
        for edu_data in result:
            if 'education_document_file' in edu_data and edu_data['education_document_file']:
                edu_data['education_document_file'] = edu_data['education_document_file'].decode()
        return result

    @api.model
    def read_education_data(self, data):
        # data = EncryptObj.Decrypt(data)
        return_data = self.env['employee.education.details'].search_read([('employee_id', '=', int(data['employee_id']))], order='year_of_passing desc', fields=['education_certificate_file_name', 'education_certificate_file_size', 'education_document_file_name', 'education_document_file_size', 'id', 'employee_id', 'institute_name', 'degree', 'specialization', 'marks_obtained', 'university_name', 'education_type', 'year_of_passing', 'from_date', 'to_date'])
        return return_data

    @api.model
    def create(self, vals):
        uid = self.env.user.id
        last_modified_datetime = datetime.datetime.utcnow()
        res = super(employee_education_details, self).create(vals)
        self.env['employee.audit.trail'].create({'employee_id': res.employee_id.id, 'company_id': res.employee_id.company_id.id, 'field_description': res.institute_name + ' Education Details has been uploaded', 'value_from': '', 'value_to': '', 'user_id': uid, 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', '')})
        return res

    @api.model
    def check_duplicate_in_school_education(self, data):
        cr = self.env.cr
        result = {}
        error_message = []
        if 'education_type' in data and data['education_type'] and data['education_type'] in ('Higher', 'Secondary'):
            query = """ SELECT id FROM employee_education_details """
            condition = """ WHERE education_type = '{0}' and employee_id = '{1}' """.format(data['education_type'], data['employee_id'])
            if 'id' in data and data['id']:
                condition += """ AND id != {0} """.format(data['id'])
            query = query + condition
            cr.execute(query)
            exisiting_duplicate_value = cr.fetchone()
            if exisiting_duplicate_value:
                error_message.append(" {0} Education Details already exist !!! ".format(data['education_type']))
            if len(error_message) > 0:
                result.update({'status': False, 'error_message': error_message})
                return result
            else:
                result.update({'status': True})
                return result
        else:
            result.update({'status': True})
            return result

    @api.model
    def save_employee_education_details(self, data):
        # data = EncryptObj.Decrypt(data)
        is_duplicate_value_not_in_school_education = self.check_duplicate_in_school_education(data)
        if 'status' in is_duplicate_value_not_in_school_education and is_duplicate_value_not_in_school_education['status']:
            if data['id']:
                self.env['employee.education.details'].browse(int(data['id'])).write(data)
            else:
                self.env['employee.education.details'].create(data)
            return True
        else:
            return is_duplicate_value_not_in_school_education

    def unlink(self):
        if self:
            for data in self:
                self.env['employee.audit.trail'].create({'employee_id': data.employee_id.id, 'company_id': data.employee_id.company_id.id, 'field_description': data.institute_name + ' Education Details has been deleted', 'value_from': '', 'value_to': '', 'user_id': self.env.user.id, 'last_modified_datetime': datetime.datetime.utcnow(), 'remarks': ''})
        res = super(employee_education_details, self).unlink()
        return res

    @api.model
    def delete_education_details(self, data):
        self.env['employee.education.details'].browse(int(data['education_details_id'])).unlink()
        return_data = self.env['employee.education.details'].search_read([('employee_id', '=', int(data['employee_id']))], order='year_of_passing desc', fields=['education_certificate_file_name', 'education_certificate_file_size', 'education_document_file_name', 'education_document_file_size', 'id', 'employee_id', 'institute_name', 'degree', 'specialization', 'marks_obtained', 'university_name', 'education_type', 'year_of_passing', 'from_date', 'to_date'])
        return return_data

    @api.model
    def get_document_file_data(self, data):
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.education.details'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', data['doc_name'])], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}


class employee_payslip_information(models.Model):
    _name = 'employee.payslip.information'
    _description = "Employee Employment Payslip Information"

    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    employee_employment_id = fields.Many2one("employee.employment.details", "Employee Employment", required=True, ondelete='cascade')
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    payslip_file_name = fields.Char("Payslip File Name")
    payslip_file_size = fields.Integer("Payslip File Size")
    payslip_file = fields.Binary("Payslip File")

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        result = super(employee_payslip_information, self).read(fields=fields, load=load)
        for exp in result:
            if 'payslip_file' in exp and exp['payslip_file']:
                exp['payslip_file'] = exp['payslip_file'].decode()
            if 'payslip_file_name' in exp and exp['payslip_file_name']:
                exp['file_type'] = exp['payslip_file_name'][-3:]
        return result

    @api.model
    def get_document_file_data(self, data):
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.payslip.information'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', 'payslip_file')], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}


class employee_employment_details(models.Model):
    _name = 'employee.employment.details'
    _description = "Employee Employment Details"
    _rec_name = 'job_title'

    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    job_title = fields.Char(string='Job Title', index=True)
    organisation_name = fields.Char(string='Organisation Name')
    years_of_experience = fields.Char("Years Of Experience")
    start_date = fields.Date(string='Start Date')
    end_date = fields.Date(string='End Date')
    employment_status = fields.Selection([('Full Time', 'Full Time'), ('Part Time', 'Part Time'), ('Contract', 'Contract')])
    reason_leaving = fields.Char('Reason for leaving')
    offer_letter_file_name = fields.Char("Offer Letter File Name")
    offer_letter_file_size = fields.Integer("Offer Letter File Size")
    offer_letter_file = fields.Binary("Offer Letter File")
    service_letter_file_name = fields.Char("Service Letter File Name")
    service_letter_file = fields.Binary("Service Letter File")
    service_letter_file_size = fields.Integer("Service Letter File Size")
    is_last_company = fields.Boolean("Is Last Employed Company", default=False)
    work_location = fields.Char("Work Location")

    payslip_ids = fields.One2many('employee.payslip.information', 'employee_employment_id', 'Payslip Details')

    def unlink(self):
        if self:
            for data in self:
                self.env['employee.audit.trail'].create({'employee_id': data.employee_id.id, 'company_id': data.employee_id.company_id.id, 'field_description': data.organisation_name + ' Employment Details has been deleted', 'value_from': '', 'value_to': '', 'user_id': self.env.user.id, 'last_modified_datetime': datetime.datetime.utcnow(), 'remarks': ''})
        res = super(employee_employment_details, self).unlink()
        return res

    @api.model
    def delete_employment_details(self, data):
        self.env['employee.employment.details'].browse(int(data['employment_details_id'])).unlink()
        return_data = self.env['employee.employment.details'].search_read([('employee_id', '=', int(data['employee_id']))], order='end_date desc', fields=['id', 'employee_id', 'job_title', 'organisation_name', 'years_of_experience', 'start_date', 'end_date', 'employment_status', 'reason_leaving', 'offer_letter_file_name', 'offer_letter_file_size', 'service_letter_file_name', 'service_letter_file_size', 'is_last_company', 'work_location', 'payslip_ids'])
        return return_data

    def create(self, vals):
        uid = self.env.user.id
        last_modified_datetime = datetime.datetime.utcnow()
        res = super(employee_employment_details, self).create(vals)
        self.env['employee.audit.trail'].create({'employee_id': res.employee_id.id, 'company_id': res.employee_id.company_id.id, 'field_description': res.organisation_name + ' Employment Details has been uploaded', 'value_from': '', 'value_to': '', 'user_id': uid, 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', '')})
        return res

    @api.model
    def is_last_company_check_duplicated(self, employee_id, employment_id):
        is_last_company_duplicated = []
        if employment_id:
            work_experience_obj = self.env['employee.employment.details'].search_read([('employee_id', '=', int(employee_id)), ('id', '!=', employment_id)], fields=['is_last_company'])
        else:
            work_experience_obj = self.env['employee.employment.details'].search_read([('employee_id', '=', int(employee_id))], fields=['is_last_company'])
        for work_experience in work_experience_obj:
            if 'is_last_company' in work_experience and work_experience['is_last_company'] and work_experience['is_last_company'] == True:
                is_last_company_duplicated.append(True)
        if len(is_last_company_duplicated) > 0:
            return True
        return False

    @api.model
    def save_employment_details(self, data):
        linked_payslip_ids = []
        pay_slip_details = data['pay_slip_details']
        data.pop('pay_slip_details')
        if data['start_date']:
            data['start_date'] = datetime.datetime.strptime(data['start_date'], "%d/%m/%Y")
        else:
            data['start_date'] = False
        if data['end_date']:
            data['end_date'] = datetime.datetime.strptime(data['end_date'], "%d/%m/%Y")
        else:
            data['end_date'] = False
        if data['id']:
            self.env['employee.employment.details'].browse(int(data['id'])).write(data)
            work_experience_id = int(data['id'])
        else:
            work_experience_obj = self.env['employee.employment.details'].create(data)
            work_experience_id = work_experience_obj.id
        for pay_slip_detail in pay_slip_details:
            pay_slip_detail['employee_employment_id'] = work_experience_id
            if pay_slip_detail['id']:
                self.env['employee.payslip.information'].browse(int(pay_slip_detail['id'])).write(pay_slip_detail)
                linked_payslip_ids.append(int(pay_slip_detail['id']))
            else:
                pay_slip_detail['employee_id'] = data['employee_id']
                paySlipObj = self.env['employee.payslip.information'].create(pay_slip_detail)
                linked_payslip_ids.append(paySlipObj.id)
        self.env['employee.payslip.information'].search([('employee_employment_id', '=', work_experience_id), ('employee_id', '=', data['employee_id']), ('id', 'not in', linked_payslip_ids)]).unlink()
        return True

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        result = super(employee_employment_details, self).read(fields=fields, load=load)
        for exp in result:
            if 'start_date' in exp and exp['start_date']:
                exp['start_date'] = exp['start_date'].strftime("%d/%m/%Y")
            if 'end_date' in exp and exp['end_date']:
                exp['end_date'] = exp['end_date'].strftime("%d/%m/%Y")
            if 'offer_letter_file' in exp and exp['offer_letter_file']:
                exp['offer_letter_file'] = exp['offer_letter_file'].decode()
            if 'service_letter_file' in exp and exp['service_letter_file']:
                exp['service_letter_file'] = exp['service_letter_file'].decode()
            if 'payslip_ids' in exp and exp['payslip_ids']:
                exp['payslip_ids'] = self.env['employee.payslip.information'].search_read([('employee_employment_id', '=', exp['id']), ('employee_id', '=', exp['employee_id'][0])], ['payslip_file_name', 'payslip_file_size'])
        return result

    @api.model
    def read_employment_data(self, data):
        return_data = self.env['employee.employment.details'].search_read([('employee_id', '=', int(data['employee_id']))], order='end_date desc', fields=['id', 'employee_id', 'job_title', 'organisation_name', 'years_of_experience', 'start_date', 'end_date', 'employment_status', 'reason_leaving', 'offer_letter_file_name', 'offer_letter_file_size', 'service_letter_file_name', 'service_letter_file_size', 'is_last_company', 'work_location', 'payslip_ids'])
        return return_data

    @api.model
    def get_document_file_data(self, data):
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.employment.details'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', data['doc_name'])], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}


class employee_identity_information(models.Model):
    _name = 'employee.identity.information'
    _description = 'Employee Identity Information'

    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    document_type = fields.Selection(DOCUMENT_TYPES, "Document Type")
    name_on_document = fields.Char("Name as on Document")
    document_number = fields.Char("Document Number")
    document_file_number = fields.Char("Document File Number")
    document_file_name = fields.Char("Document File Name")
    document_file_size = fields.Integer("Document File Size")
    document_file = fields.Binary("Document File")

    def unlink(self):
        if self:
            for data in self:
                self.env['employee.audit.trail'].create({'employee_id': data.employee_id.id, 'company_id': data.employee_id.company_id.id, 'field_description': data.document_type + ' Document has been deleted', 'value_from': '', 'value_to': '', 'user_id': self.env.user.id, 'last_modified_datetime': datetime.datetime.utcnow(), 'remarks': ''})
        res = super(employee_identity_information, self).unlink()
        return res

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        if fields and 'document_type' not in fields:
            fields.append('document_type')
        result = super(employee_identity_information, self).read(fields=fields, load=load)
        for identity_data in result:
            if 'create_date' in identity_data and identity_data['create_date']:
                identity_data['create_date'] = identity_data['create_date'].strftime("%d/%m/%Y")
            if 'document_file' in identity_data and identity_data['document_file']:
                identity_data['document_file'] = identity_data['document_file'].decode()
        sorting_list = ['Aadhaar', 'PAN', 'Driving License', 'EPFO', 'Passport', 'Current Address Proof Document']
        result = sorted(result, key=lambda i: sorting_list.index(i['document_type']))
        return result

    @api.model
    def read_identity_data(self, data):
        if 'id' not in data:
            if 'type' in data and data['type']:
                return_data = self.env['employee.identity.information'].search_read([('employee_id', '=', int(data['employee_id'])), ('document_type', '=', str(data['type']))], ['id', 'employee_id', 'document_type', 'name_on_document', 'document_file_name', 'document_file_size', 'document_number', 'document_file_number', 'create_date'])
            else:
                return_data = self.env['employee.identity.information'].search_read([('employee_id', '=', int(data['employee_id']))], ['id', 'employee_id', 'document_type', 'name_on_document', 'document_file_name', 'document_file_size', 'document_number', 'document_file_number', 'create_date'])
        else:
            return_data = self.env['employee.identity.information'].search_read([('id', '=', int(data['id']))], ['id', 'employee_id', 'document_type', 'name_on_document', 'document_file_name', 'document_file_size', 'document_number', 'document_file_number', 'create_date'])
        return return_data

    def create_employee_audit_trail(self, ids, vals):
        uid = self.env.uid
        value_from = False
        value_to = False

        if isinstance(ids, (int, float, complex)):
            self_obj = self.browse(ids)
        elif isinstance(ids, (tuple, list, dict, set)):
            self_obj = self.browse(ids[0])

        ir_model = self.env['ir.model']
        ir_model_fields = self.env['ir.model.fields']
        employee_audit_trail = self.env['employee.audit.trail']

        model_id = ir_model.search([('model', '=', 'employee.identity.information')])

        for field in vals:
            model_fields_ids = ir_model_fields.search([('model', '=', 'employee.identity.information'), ('model_id', '=', model_id.id), ('name', '=', field), ('ttype', '!=', 'one2many'), ('ttype', '!=', 'many2many'), ('ttype', '!=', 'binary')])
            if model_fields_ids:
                model_fields_obj = ir_model_fields.browse(model_fields_ids[0].id)
                field_description = model_fields_obj.field_description
                ttype = model_fields_obj.ttype
                value_from_obj = eval('self.' + str(field))

                if ttype == 'many2one':
                    relation = model_fields_obj.relation
                    if vals[field]:
                        value_to_obj = eval("self.env['" + str(relation) + "'].browse(" + str(vals[field]) + ")")
                        if value_to_obj and relation == 'res.users':
                            if value_from_obj:
                                value_from = str(value_from_obj.name) + "(" + str(value_from_obj.login) + ")"
                            value_to = str(value_to_obj.name) + "(" + str(value_to_obj.login) + ")"
                        elif value_to_obj and relation == 'employee.profile':
                            if value_from_obj:
                                if value_from_obj.middle_name:
                                    value_from = value_from_obj.first_name + ' ' + value_from_obj.middle_name + ' ' + value_from_obj.last_name
                                else:
                                    value_from = value_from_obj.first_name + ' ' + value_from_obj.last_name
                            if value_to_obj:
                                if value_to_obj.middle_name:
                                    value_to = value_to_obj.first_name + ' ' + value_to_obj.middle_name + ' ' + value_to_obj.last_name
                                else:
                                    value_to = value_to_obj.first_name + ' ' + value_to_obj.last_name
                        # elif value_to_obj:
                        elif value_to_obj and relation != 'res.agents.tasks':
                            if value_from_obj:
                                value_from = value_from_obj.name
                            value_to = value_to_obj.name
                        else:
                            value_to = ''
                    else:
                        if relation == 'res.users':
                            if value_from_obj:
                                value_from = str(value_from_obj.name) + "(" + str(value_from_obj.login) + ")"
                            value_to = False
                        else:
                            if value_from_obj and relation != 'res.agents.tasks':
                                value_from = value_from_obj.name
                            value_to = False
                elif ttype == 'date':
                    if value_from_obj:
                        value_from = eval('self.' + str(field)).strftime("%d/%m/%Y")
                    if vals[field]:
                        if isinstance(vals[field], str):
                            vals[field] = datetime.datetime.strptime(vals[field], '%Y-%m-%d')
                        value_to = vals[field].strftime("%d/%m/%Y")
                elif ttype == 'datetime':
                    if value_from_obj:
                        value_from = eval('self.' + str(field))
                        dateutc = pytz.timezone('UTC').localize(value_from)
                        dateeastern = dateutc.astimezone(pytz.timezone('US/Eastern'))
                        value_from = dateeastern.strftime("%d/%m/%Y" + ',%H:%M:%S')
                    if vals[field]:
                        value_to = vals[field]
                        dateutc = pytz.timezone('UTC').localize(value_to)
                        dateeastern = dateutc.astimezone(pytz.timezone('US/Eastern'))
                        value_to = dateeastern.strftime("%d/%m/%Y" + ',%H:%M:%S')
                elif ttype == 'integer':
                    value_from = eval('self.' + str(field))
                    value_to = int(vals[field] or 0)
                elif ttype == 'float':
                    value_from = eval('self.' + str(field))
                    value_to = float(vals[field] or 0.0)
                else:
                    value_from = eval('self.' + str(field))
                    value_to = vals[field]

                user_id = uid
                last_modified_datetime = datetime.datetime.utcnow()
                if value_from != value_to:
                    if not ttype == 'boolean':
                        if not value_from:
                            value_from = ''
                        if not value_to:
                            value_to = ''
                    audit_trail_vals = {'employee_id': self_obj.employee_id.id, 'field_description': self_obj.document_type + " Document - " + field_description, 'value_from': value_from, 'value_to': value_to if value_to != False or ttype == 'boolean' else '', 'user_id': user_id, 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', '')}
                    if value_from == '' and value_to == '':
                        pass
                    else:
                        employee_audit_trail.create(audit_trail_vals)
                value_from = False
                value_to = False
                field_description = False
        return True

    # def write(self, vals):
    #     cr = self.env.cr
    #     record_id = self.id
    #     # self.create_employee_audit_trail(record_id,vals)
    #     return super(employee_identity_information, self).write(vals)

    @api.model
    def create(self, vals):
        uid = self.env.user.id
        last_modified_datetime = datetime.datetime.utcnow()
        res = super(employee_identity_information, self).create(vals)
        self.env['employee.audit.trail'].create({'employee_id': res.employee_id.id, 'field_description': res.document_type + ' Document has been uploaded', 'value_from': '', 'value_to': '', 'user_id': uid, 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', ''), 'company_id': res.employee_id.company_id.id, })
        return res

    @api.model
    def get_document_file_data(self, data):
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.identity.information'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', 'document_file')], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}

    @api.model
    def delete_identity_details(self, data):
        context = self.env.context
        self.env['employee.identity.information'].browse(int(data['identity_details_id'])).unlink()
        return_data = self.env['employee.identity.information'].with_context(context).search_read([('employee_id', '=', int(data['employee_id']))], ['id', 'employee_id', 'document_type', 'name_on_document', 'document_file_name', 'document_file_size', 'document_number', 'document_file_number', 'create_date'])
        return return_data

    @api.model
    def save_parsed_document(self, data):
        if 'employee_data' in data:
            self.env['employee.profile'].save_employee_profile_data(data['employee_data'], False)
        data = data['doc_data']
        if 'id' in data and data['id']:
            self.env['employee.identity.information'].browse(int(data['id'])).write(data)
        else:
            self.env['employee.identity.information'].create(data)
        return True


class employee_salary_structure(models.Model):
    _name = 'employee.salary.structure'
    _description = 'Employee Salary Structure Details'
    _order = 'effective_date desc,create_date desc'

    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    effective_date = fields.Date(string='Effective Date', required=True)
    salary_structure_details = fields.Text("Salary Structure Details")
    status = fields.Selection([('Initiated', 'Initiated'), ('Approved', 'Approved'), ('Rejected', 'Rejected')], default='Approved')
    additional_notes = fields.Text("Additional Notes")
    active = fields.Boolean("Active", default=True)

    @api.model
    def get_employee_salary_structure_details(self, data):
        if 'is_authentication_required' in data and data['is_authentication_required']:
            base64_password = data['password']
            base64_bytes = base64_password.encode()
            password_bytes = base64.b64decode(base64_bytes)
            password = password_bytes.decode()
            password = urllib.parse.unquote(password)
            self.env['res.users']._check_credentials(password, {'interactive': False})
        salary_structure_data = self.env['employee.salary.structure'].search_read([('employee_id', '=', data['employee_id']), ('active', '=', True)], fields=[])
        for data in salary_structure_data:
            data['salary_structure_details'] = json.loads(data['salary_structure_details'].replace("'", '"'))
            if 'additional_notes' in data and data['additional_notes']:
                data['additional_notes'] = json.loads(data['additional_notes'].replace("'", '"'))
            else:
                data['additional_notes'] = []

        salary_structure_data = salary_structure_data[0] if salary_structure_data else []
        return salary_structure_data

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        result = super(employee_salary_structure, self).read(fields=fields, load=load)
        for res in result:
            if 'effective_date' in res and res['effective_date']:
                res['effective_date'] = res['effective_date'].strftime("%d/%m/%Y")
        return result

    @api.model
    def create(self, vals):
        uid = self.env.user.id
        last_modified_datetime = datetime.datetime.utcnow()
        res = super(employee_salary_structure, self).create(vals)
        self.env['employee.audit.trail'].create({'employee_id': res.employee_id.id, 'field_description': res.employee_id.first_name + ' Salary Structure Details has been uploaded', 'value_from': '', 'value_to': '', 'user_id': uid, 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', ''), 'company_id': res.employee_id.company_id.id, })
        return res

    @api.model
    def save_employee_salary_structure(self, data):
        if 'effective_date' in data:
            if data['effective_date']:
                data['effective_date'] = datetime.datetime.strptime(data['effective_date'], "%d/%m/%Y")
            else:
                data['effective_date'] = False
        if 'id' in data and data['id']:
            salary_structure_obj = self.env['employee.salary.structure'].browse(int(data['id']))
            if salary_structure_obj:
                salary_structure_obj.write(data)
        else:
            self.env['employee.salary.structure'].create(data)
        return True


class employee_resignation_documents(models.Model):
    _name = 'employee.resignation.documents'
    _description = "Employee Resignation Documents"

    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    file_data = fields.Binary("Resignation File")
    filename = fields.Char("Resignation Filename")

    @api.model
    def get_resignation_document_file_data(self, data):
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.resignation.documents'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', 'file_data')], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}

    @api.model
    def get_employee_resignation_details(self, employee_profile_id):
        op_data = dict()
        employee_resignation_details = []
        employee_exit_details = []
        if employee_profile_id:
            employee_resignation_details = self.env['employee.resignation.documents'].search_read([('employee_id', '=', int(employee_profile_id))], order='write_date desc', fields=['id', 'employee_id', 'filename'], limit=1)
            employee_resignation_details = employee_resignation_details[0] if employee_resignation_details else []
            employee_exit_details = self.env['employee.exit.data'].search_read([('employee_id', '=', int(employee_profile_id)), ('status', '=', 'Approved')], order='write_date desc', limit=1)
            employee_exit_details = employee_exit_details[0] if employee_exit_details else []
        op_data['employee_resignation_details'] = employee_resignation_details
        op_data['employee_exit_details'] = employee_exit_details
        return op_data


class employee_supporting_documents(models.Model):
    _name = 'employee.supporting.documents'
    _description = "Employee Supporting Documents"

    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    document_file = fields.Binary("Document File")
    document_file_name = fields.Char("Document File Name")
    document_type_id = fields.Many2one("document.type", "Document Type")

    @api.model
    def download_document_file_data(self, record_id):
        filename = self.env['employee.supporting.documents'].search([('id', '=', int(record_id))])
        filecontent = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.supporting.documents'), ('res_id', '=', int(record_id)), ('res_field', '=', 'document_file')], ['raw'])
        if filename and filecontent and len(filecontent):
            filecontent = base64.b64encode(filecontent[0]['raw']).decode()
            return {'filecontent': filecontent, 'filename': filename.document_file_name}
        return {'filecontent': False}

    @api.model
    def get_document_file_data(self, data):
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.supporting.documents'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', data['doc_name'])], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        result = super(employee_supporting_documents, self).read(fields=fields, load=load)
        for res in result:
            if 'document_file' in res and res['document_file']:
                res['document_file'] = res['document_file'].decode()
            if 'id' in res and res['id']:
                res['document_file_size'] = self.env['ir.attachment'].sudo().search_read([('res_model', '=', 'employee.supporting.documents'), ('res_id', '=', int(res['id'])), ('res_field', '=', 'document_file')], ['file_size'])
                res['document_file_size'] = res['document_file_size'][0]['file_size'] if res['document_file_size'] and res['document_file_size'][0] else ''
        return result

    @api.model
    def create(self, vals):
        uid = self.env.user.id
        last_modified_datetime = datetime.datetime.utcnow()
        res = super(employee_supporting_documents, self).create(vals)
        self.env['employee.audit.trail'].create({'employee_id': res.employee_id.id, 'field_description': res.employee_id.first_name + ' has uploaded ' + res.document_type_id.name + ' file as Supporting Document', 'value_from': '', 'value_to': '', 'user_id': uid, 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', ''), 'company_id': res.employee_id.company_id.id, })
        return res

    @api.model
    def check_duplicate_document_type(self, data):
        is_duplicate_doc_type = []
        document_type_ids = []
        for supportingDoc in data:
            if 'document_type_id' in supportingDoc and supportingDoc['document_type_id']:
                document_type_ids.append(supportingDoc['document_type_id'])

        for ids in document_type_ids:
            if document_type_ids.count(ids) > 1:
                is_duplicate_doc_type.append(True)

        if is_duplicate_doc_type and len(is_duplicate_doc_type) > 0:
            return {'status': False, 'error_message': '<li>Please Select Different Document Type to Upload</li>'}
        return {'status': True}

    @api.model
    def save_supporting_document_data(self, documents_data):
        linked_doc_ids = []
        employee_ids = []
        is_document_type_duplicated = {}
        if documents_data and len(documents_data) > 1:
            is_document_type_duplicated = self.check_duplicate_document_type(documents_data)
        if 'status' in is_document_type_duplicated and not is_document_type_duplicated['status']:
            return is_document_type_duplicated
        else:
            for data in documents_data:
                if 'clear_data' in data and data['clear_data']:
                    employee_ids.append(int(data['employee_id']))
                else:
                    employee_ids.append(int(data['employee_id']))
                    if 'id' in data and data['id']:
                        self.env['employee.supporting.documents'].browse(int(data['id'])).write(data)
                        linked_doc_ids.append(int(data['id']))
                    else:
                        supportingDocObj = self.env['employee.supporting.documents'].create(data)
                        linked_doc_ids.append(supportingDocObj.id)
            self.env['employee.supporting.documents'].search([('employee_id', 'in', employee_ids), ('id', 'not in', linked_doc_ids)]).unlink()
            return {'status': True}


class employee_insurance_card_data(models.Model):
    _name = 'employee.insurance.card.data'
    _description = "Employee Insurance Card Data"
    _order = 'create_date desc'

    employee_id = fields.Many2one("employee.profile", "Employee", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    file_data = fields.Binary("Resignation File")
    filename = fields.Char("Resignation Filename")

    @api.model
    def get_document_file_data(self, data):
        if 'doc_id' in data and data['doc_id']:
            attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.insurance.card.data'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', 'file_data')], ['raw'])
            if attachment_data and len(attachment_data):
                attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
                return {'attachment_data': attachment_data}
        return {'attachment_data': False}

    @api.model
    def get_employee_insurance_details(self, employee_profile_id):
        employee_insurance_details = []
        if employee_profile_id:
            employee_insurance_details = self.env['employee.insurance.card.data'].search_read([('employee_id', '=', int(employee_profile_id))], order='write_date desc', fields=['id', 'employee_id', 'filename'], limit=1)
            if employee_insurance_details:
                employee_insurance_details = employee_insurance_details[0]
                attachment_size = self.env['ir.attachment'].search_read([('res_model', '=', 'employee.insurance.card.data'), ('res_id', '=', int(employee_insurance_details['id'])), ('res_field', '=', 'file_data')], ['file_size'])
                if attachment_size:
                    employee_insurance_details['file_size'] = human_size(attachment_size[0]['file_size']).upper()
            else:
                employee_insurance_details = []
        return employee_insurance_details

    @api.model
    def import_employee_insurance_files(self, data):
        file_like_object = io.BytesIO(base64.b64decode(data['zipObj']))
        zipfile_ob = ZipFile(file_like_object)
        folder_struct = ''
        temp_list = []
        for index, file_name in enumerate(zipfile_ob.namelist()):
            if file_name[-3:] != 'pdf':
                folder_struct = file_name
            if folder_struct and file_name[-3:] == 'pdf':
                folder_file_name = file_name.split('/')[-2]
                file_part = folder_file_name.split('_')
                employee_internal_id = file_part[0]
                insurance_policy_number = file_part[1]
                insurance_policy_number = insurance_policy_number.split('.')[0]
                temp_list.append([folder_struct, employee_internal_id, insurance_policy_number, file_name])
        data_list = [list(item[1]) for item in itertools.groupby(sorted(temp_list), key=lambda x: x[1])]
        for data_file in data_list:
            employee_internal_id = data_file[0][1]
            insurance_policy_number = data_file[0][2]
            empObj = self.env['employee.profile'].search([('employee_internal_id', '=', employee_internal_id.strip())])
            empObj.write({'insurance_policy_number': insurance_policy_number})
            # logging.info('EMPLOYEE ID: ' + employee_internal_id)
            # logging.info('INSURANCE NUMBER: ' + insurance_policy_number)
            files = []
            empInsuranceObj = {}
            for file in data_file:
                # logging.info('FILE NAME: ' + file[3])
                files.append(zipfile_ob.read(file[3]))
            file_bytes_data = merge_pdf(files)
            empInsuranceObj['employee_id'] = empObj.id
            empInsuranceObj['filename'] = insurance_policy_number + '.pdf'
            empInsuranceObj['file_data'] = base64.b64encode(file_bytes_data)
            existingObj = self.env['employee.insurance.card.data'].search([('employee_id', '=', empObj.id)])
            if not existingObj:
                self.env['employee.insurance.card.data'].create(empInsuranceObj)
            else:
                existingObj.write(empInsuranceObj)
            # logging.info('===================================================')
        return True
