# -*- coding: utf-8 -*-
# import odoo
from odoo import api, fields, models, _, tools
import logging
import datetime
import base64
import pytz
import json
from odoo.exceptions import ValidationError, UserError
from odoo.tools.pdf import merge_pdf
# from .bank_ifsc import BankDetails
from ast import literal_eval
import re
import traceback

PROFILE_STATUS = [('Initiated', 'Initiated'), ('Submitted', 'Submitted'), ('Accepted', 'Accepted'), ('Rejected', 'Rejected')]
GENDER = [('Male', 'Male'), ('Female', 'Female'), ('Others', 'Others')]
INTERNSHIP_TYPE = [('Paid', 'Paid'), ('Unpaid', 'Unpaid')]
INCREMENT_LETTER_TYPE = [('Increment Letter', 'Increment Letter'), ('Offer Letter', 'Offer Letter')]
EDUCATION_TYPE = [('Higher', 'Higher'), ('Secondary', 'Secondary'), ('Diploma', 'Diploma'), ('Graduation', 'Graduation'), ('Post Graduation', 'Post Graduation')]


class candidate_profile(models.Model):
    _name = 'candidate.profile'
    _description = "Candidate Profile"
    _order = 'create_date desc'
    _rec_name = 'first_name'

    candidate_internal_id = fields.Char('Candidate Internal ID')
    company_id = fields.Many2one('res.company', string='Company', index=True, default=lambda self: self.env.company)
    first_name = fields.Char('First Name', required=True)
    middle_name = fields.Char('Middle Name')
    last_name = fields.Char('Last Name')
    name = fields.Char('Complete Name', compute='_compute_complete_name', store=False)
    personal_email = fields.Char("Personal Email")
    mobile = fields.Char('Mobile Number', required=True)
    alternate_mobile = fields.Char('Alternate Mobile Number')
    mobile_country_code = fields.Char('Mobile Country Code')
    alternate_mobile_country_code = fields.Char('Alternate Mobile Country Code')
    gender = fields.Selection(GENDER, "Gender", index=True)
    nationality_id = fields.Many2one("res.nationality", "Nationality", ondelete='restrict', index=True)
    date_of_joining = fields.Date("Date Of Joining")
    designation = fields.Char("Designation")
    work_location = fields.Char("Work Location")
    is_active = fields.Boolean('Active', default=True)
    status = fields.Selection(PROFILE_STATUS, "Status", default="Initiated")
    is_fresher = fields.Boolean("Is Fresher", default=False)

    candidate_audit_trail_id = fields.One2many("candidate.audit.trail", "candidate_id", "Candidate Audit Trail Details")
    candidate_increment_letter_data_id = fields.One2many("candidate.increment.letter.data", "candidate_id", "Candidate Increment Letter")
    candidate_supporting_document_id = fields.One2many("candidate.supporting.documents", "candidate_id", "Candidate Supporting Document Details")
    candidate_offer_letter_id = fields.One2many("candidate.offer.letter", "candidate_id", "Candidate Offer Letter Details")
    candidate_appointment_letter_id = fields.One2many("candidate.appointment.letter", "candidate_id", "Candidate Appointment Letter Details")
    candidate_education_id = fields.One2many("candidate.education.details", "candidate_id", "Candidate Education Details")

    is_intern = fields.Boolean("Is Intern", default=False)
    internship_type = fields.Selection(INTERNSHIP_TYPE, "Internship Type", index=True)
    intern_start_date = fields.Date('Internship Start Date')
    intern_end_date = fields.Date('Internship End Date')
    intern_location = fields.Char("Intern Location")

    city = fields.Char("City")
    state_id = fields.Many2one("res.country.state", "State", ondelete='restrict')
    country_id = fields.Many2one("res.country", "Country", ondelete='restrict')
    zipcode = fields.Char("Zipcode")

    def name_get(self):
        result = []
        for record in self:
            name = f"{record.name} ({record.candidate_internal_id})" if record.candidate_internal_id else record.name
            result.append((record.id, name))
        return result

    def _name_search(self, name, args=None, operator='ilike', limit=80):
        args = args or []
        domain = []
        if name:
            domain = ['|', ('first_name', operator, name), '|', ('last_name', operator, name), ('candidate_internal_id', operator, name)]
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

    @api.model
    def check_signed_offer_letter_uploaded(self, data):
        is_signed_offer_letter_uploaded = []
        is_signed_appointment_letter_uploaded = []
        if 'candidate_id' in data and data['candidate_id']:
            signedOfferLetterID = self.env['document.type'].search([('name', '=', 'Signed Offer Letter')]).id
            signedAppointmentLetterID = self.env['document.type'].search([('name', '=', 'Signed Appointment Letter')]).id
            candidateSupportingDocObj = self.env['candidate.supporting.documents'].search_read([('candidate_id', '=', int(data['candidate_id']))], fields=['document_type_id'])
            for candidateSupportingDoc in candidateSupportingDocObj:
                document_type_id = candidateSupportingDoc['document_type_id'][0] if candidateSupportingDoc['document_type_id'] else False
                if document_type_id == signedOfferLetterID:
                    is_signed_offer_letter_uploaded.append(candidateSupportingDoc)
                if document_type_id == signedAppointmentLetterID:
                    is_signed_appointment_letter_uploaded.append(candidateSupportingDoc)
            if is_signed_offer_letter_uploaded and len(is_signed_offer_letter_uploaded) and is_signed_appointment_letter_uploaded and len(is_signed_appointment_letter_uploaded) > 0:
                return True
        return False

    @api.model
    def reject_candidate_data(self, data):
        for id in data:
            self.env['candidate.profile'].browse(id).write({'status': 'Rejected', 'is_active': False})
        return True

    @api.model
    def accept_candidate_data(self, data):
        for id in data:
            self.env['candidate.profile'].browse(id).write({'status': 'Accepted'})
        return True

    @api.model
    def get_candidate_data(self, data):
        queryCondition = ""
        if not data: data = {}
        query = """
            SELECT id, candidate_internal_id, CONCAT_WS(' ',first_name, middle_name, last_name) as candidate_name, personal_email, mobile,
            to_char(date_of_joining, 'DD/MM/YYYY') doj, COALESCE(work_location,'') work_location, date_of_joining, is_active,alternate_mobile, status
            FROM candidate_profile cp
            WHERE 1=1 
        """
        query = query + ' %(where)s'
        search_data = self.env['candidate.profile']._search([])
        prefix_term = lambda prefix, term: ('%s %s' % (prefix, term)) if term else ''
        if not isinstance(search_data, int) and not isinstance(search_data, list):
            from_clause, where_clause, where_clause_params = search_data.get_sql()
            where_str = where_clause and ("  %s" % where_clause) or ''
            where_clause = where_clause.replace(from_clause, 'cp')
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
                    queryCondition += ''' and (CONCAT_WS(' ',cp.first_name, cp.middle_name, cp.last_name)::text ilike '%s'
                                    OR CONCAT_WS(' ', cp.first_name, cp.last_name)::text ilike '%s'
                                    OR to_char(cp.date_of_joining,'DD/MM/YYYY') ilike '%s'
                                    OR cp.personal_email::text ilike '%s'
                                    OR CONCAT_WS(' ',cp.mobile_country_code,CONCAT_WS(' ',substring(cp.mobile,1 ,5),substring(cp.mobile,6)))::text ilike '%s'
                                    OR CONCAT_WS(' ',cp.alternate_mobile_country_code,CONCAT_WS(' ',substring(cp.alternate_mobile,1 ,5),substring(cp.alternate_mobile,6)))::text ilike '%s'
                                    OR cp.status::text ilike '%s'
                                    OR cp.candidate_internal_id::text ilike '%s' 
                                    OR cp.work_location::text ilike '%s')
                    ''' % ('%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%', '%' + filter_dict['global_search_value'] + '%')
                if 'status_filter' in filter_dict and filter_dict['status_filter']:
                    status_filter = filter_dict['status_filter']
                    queryCondition += ''' AND ( '''
                    if 'All' in status_filter:
                        status_filter = []
                    if 'Initiated' in status_filter:
                        queryCondition += ''' (cp.status = 'Initiated' and cp.is_active = True) or '''
                    if 'Submitted' in status_filter:
                        queryCondition += ''' (cp.status = 'Submitted' and cp.is_active = True) or '''
                    if 'Accepted' in status_filter:
                        queryCondition += ''' (cp.status = 'Accepted' and cp.is_active = True) or '''
                    if 'Rejected' in status_filter:
                        queryCondition += ''' (cp.status = 'Rejected') or '''
                    if isinstance(status_filter, list) and len(status_filter) > 0:
                        for index in range(0, len(status_filter)):
                            if index == 0:
                                queryCondition += '''  cp.status::text ilike '%s' and cp.is_active = True ''' % ('%' + status_filter[index] + '%')
                            else:
                                queryCondition += ''' or cp.status::text ilike '%s' and cp.is_active = True''' % ('%' + status_filter[index] + '%')
                    else:
                        if status_filter:
                            queryCondition += '''  cp.status::text ilike '%s' and cp.is_active = True ''' % ('%' + status_filter + '%')
                        else:
                            queryCondition += ''' cp.is_active = True and 1=1'''
                    queryCondition += ''' ) '''
        else:
            queryCondition += ''' and cp.is_active = True '''
        if data['length'] == -1:
            queryOrder = ''' ORDER BY %s  OFFSET %s  ''' % (data['order'], data['start'])
        else:
            queryOrder = ''' ORDER BY %s  OFFSET %s LIMIT %s ''' % (data['order'], data['start'], data['length'])
        data = self.env['employee.profile'].execute_tree_view(query, queryCondition, queryOrder)
        form_action_id = self.env['ir.actions.client'].sudo().search([('tag', '=', 'hr.xploria.temporary.candidate.profile.form.view'), ('context', '=', '{}')])
        data['form_action_id'] = form_action_id.id if form_action_id else False
        # data['has_access'] = True
        if self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
            data['has_access'] = True
        else:
            data['has_access'] = False
        return data

    @api.model
    def get_candidate_details(self, ip_data=None):
        data = dict()
        data['candidate_profile_obj'] = []
        user_company_id = self.env.user.company_id.id
        candidate_profile_id = ip_data.get('candidate_profile_id', False)
        data['has_access'] = True
        candidate_tree_action_id = self.env['ir.actions.client'].sudo().search([('tag', '=', 'hr.xploria.temporary.candidate.profile.tree.view'), ('context', '=', '{}')])
        data['candidate_tree_action_id'] = candidate_tree_action_id.id if candidate_tree_action_id else False
        if candidate_profile_id:
            if self.check_employee_access(candidate_profile_id) and self.env.user.has_group('hr_xploria.group_hr_xploria_admin'):
                candidate_profile_obj = self.env['candidate.profile'].search_read([('id', '=', candidate_profile_id)])
                candidate_profile_obj = candidate_profile_obj[0]
                data['candidate_profile_obj'] = candidate_profile_obj
                return data
            else:
                data['has_access'] = False
                return data
        return data

    @api.model
    def check_employee_access(self, candidate_profile_id):
        try:
            self.env['candidate.profile'].browse(candidate_profile_id).check_access_rule('read')
            return True
        except Exception as e:
            logging.info(e)
            logging.info(traceback.format_exc())
            return False

    @api.model
    def save_candidate_profile_data(self, data):
        if 'candidate_profile_data' in data and 'date_of_joining' in data['candidate_profile_data']:
            if data['candidate_profile_data']['date_of_joining']:
                data['candidate_profile_data']['date_of_joining'] = datetime.datetime.strptime(data['candidate_profile_data']['date_of_joining'], "%d/%m/%Y")
            else:
                data['candidate_profile_data']['date_of_joining'] = False

        if 'candidate_profile_data' in data and 'intern_start_date' in data['candidate_profile_data']:
            if data['candidate_profile_data']['intern_start_date']:
                data['candidate_profile_data']['intern_start_date'] = datetime.datetime.strptime(data['candidate_profile_data']['intern_start_date'], "%d/%m/%Y")
            else:
                data['candidate_profile_data']['intern_start_date'] = False

        if 'candidate_profile_data' in data and 'intern_end_date' in data['candidate_profile_data']:
            if data['candidate_profile_data']['intern_end_date']:
                data['candidate_profile_data']['intern_end_date'] = datetime.datetime.strptime(data['candidate_profile_data']['intern_end_date'], "%d/%m/%Y")
            else:
                data['candidate_profile_data']['intern_end_date'] = False
        if data['record_id']:
            record_id = int(data['record_id'])
            self.env['candidate.profile'].browse(record_id).write(data['candidate_profile_data'])
        else:
            CandidateObj = self.env['candidate.profile'].create(data['candidate_profile_data'])
            data['record_id'] = CandidateObj.id
        return {'status': True, 'candidate_id': data['record_id']}

    def write(self, vals):
        record_id = self.id
        self.create_candidate_audit_trail(record_id, vals)
        if vals and (vals.get('is_active') and vals['is_active'] == False):
            self.id.write({'active': vals['is_active']})
        candidate_profile_obj = super(candidate_profile, self).write(vals)
        return candidate_profile_obj

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        result = super(candidate_profile, self).read(fields=fields, load=load)
        for candidate_profile_obj in result:
            if 'create_date' in candidate_profile_obj and candidate_profile_obj['create_date']:
                candidate_profile_obj['create_date'] = candidate_profile_obj['create_date'].strftime("%d/%m/%Y")
            if 'date_of_joining' in candidate_profile_obj and candidate_profile_obj['date_of_joining']:
                candidate_profile_obj['date_of_joining'] = candidate_profile_obj['date_of_joining'].strftime("%d/%m/%Y")
            if 'intern_start_date' in candidate_profile_obj and candidate_profile_obj['intern_start_date']:
                candidate_profile_obj['intern_start_date'] = candidate_profile_obj['intern_start_date'].strftime("%d/%m/%Y")
            if 'intern_end_date' in candidate_profile_obj and candidate_profile_obj['intern_end_date']:
                candidate_profile_obj['intern_end_date'] = candidate_profile_obj['intern_end_date'].strftime("%d/%m/%Y")
        return result

    @api.model
    def create(self, vals):
        if 'candidate_internal_id' not in vals or vals['candidate_internal_id'] == '':
            seq_code = str(self.env.user.company_id.name) + '-C-' + str(self.env.user.company_id.alias_name)
            seq_name = 'Candidate Profile Sequence for %s' % (self.env.user.company_id.name)
            seqObj = self.env['ir.sequence'].sudo().search([('code', '=', seq_code), ('name', '=', seq_name)])
            if seqObj:
                vals['candidate_internal_id'] = 'C' + str(self.env['ir.sequence'].next_by_code('%s-C-%s' % (self.env.user.company_id.name, self.env.user.company_id.alias_name)))
            else:
                seq_vals = {'name': 'Candidate Profile Sequence for %s' % (self.env.user.company_id.name), 'code': '%s-C-%s' % (self.env.user.company_id.name, self.env.user.company_id.alias_name), 'implementation': 'standard', 'prefix': '{0}'.format(self.env.user.company_id.alias_name), 'padding': 4, # 'use_date_range': True,
                            'company_id': self.env.user.company_id.id}
                seq = self.env['ir.sequence'].sudo().create(seq_vals)
                vals['candidate_internal_id'] = 'C' + str(self.env['ir.sequence'].next_by_code('%s-C-%s' % (self.env.user.company_id.name, self.env.user.company_id.alias_name)))
        res = super(candidate_profile, self).create(vals)
        self.env['candidate.audit.trail'].create({'candidate_id': res.id, 'company_id': res.company_id.id, 'field_description': res.first_name + ' Candidate Profile is created', 'value_from': '', 'value_to': '', 'last_modified_datetime': datetime.datetime.utcnow(), 'remarks': vals.get('remarks', '')})
        return res

    @api.model
    def get_candidate_email_audit_details(self, data):
        cr = self._cr
        cr.execute(""" SELECT mail_date_sent, mail_to, mail_cc, mail_subject, mail_body, state, mail_sender as mail_from,id
            FROM candidate_mail_correspondence
            WHERE candidate_id = {0}""".format(int(data['candidate_id'])))
        email_audit_data = cr.dictfetchall()
        for audit in email_audit_data:
            audit['mail_date_sent_str'] = self.env['employee.profile'].convert_datetime_field(audit['mail_date_sent'], self.env.user)
            email_attachments = self.env['candidate.mail.correspondence.attachment'].search_read([('correspondence_id', '=', audit['id'])], fields=['id', 'name', 'attachment_file', 'correspondence_id'])
            for email_attachment in email_attachments:
                if email_attachment['correspondence_id'][0] == audit['id']:
                    audit['mail_body'] = audit['mail_body'] + '''<footer><a class="view_employee_email_attach_doc" data_file_name="{0}" data_id="{1}" href="javascript:;">
                                                            {2}
                                                        </a></footer>'''.format(email_attachment['name'], email_attachment['id'], email_attachment['name'])
        return email_audit_data

    @api.model
    def get_candidate_audit_details(self, data):
        cr = self._cr
        # audit_data = self.env['employee.audit.trail'].search_read([('employee_id','=',int(data['employee_id']))])
        cr.execute(""" SELECT audit.last_modified_datetime, rp.name, 
            CASE WHEN audit.field_description ilike '%created%' OR (audit.value_from = '' AND value_to = '') THEN audit.field_description
            ELSE CONCAT_WS(' ',audit.field_description,'has been modified from',COALESCE(NULLIF(audit.value_from,''),'Null'),'to', audit.value_to)
            END as remarks
            FROM candidate_audit_trail audit
            LEFT JOIN res_users res ON res.id = audit.write_uid
            LEFT JOIN res_partner rp ON rp.id = res.partner_id
            WHERE audit.candidate_id = {0}""".format(data['candidate_id']))
        audit_data = cr.dictfetchall()
        for audit in audit_data:
            if audit['last_modified_datetime']:
                audit['last_modified_datetime_str'] = self.env['employee.profile'].convert_datetime_field(audit['last_modified_datetime'], self.env.user)
        return audit_data

    def create_candidate_audit_trail(self, ids, vals):
        uid = self.env.uid
        value_to = False

        if isinstance(ids, (int, float, complex)):
            self_obj = self.browse(ids)
        elif isinstance(ids, (tuple, list, dict, set)):
            self_obj = self.browse(ids[0])

        ir_model = self.env['ir.model']
        ir_model_fields = self.env['ir.model.fields']
        candidate_audit_trail = self.env['candidate.audit.trail']

        model_id = ir_model.search([('model', '=', 'candidate.profile')])

        for field in vals:
            model_fields_ids = ir_model_fields.search([('model', '=', 'candidate.profile'), ('model_id', '=', model_id.id), ('name', '=', field), ('ttype', '!=', 'one2many'), ('ttype', '!=', 'many2many')])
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
                        elif value_to_obj and relation == 'candidate.profile':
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
                else:
                    # value_from = eval('self.'+str(field))
                    value_to = vals[field]

                last_modified_datetime = datetime.datetime.utcnow()
                if field_description != 'Image' and field_description != 'User' and field_description != "User's partner":
                    if value_from != value_to:
                        if not ttype == 'boolean':
                            if not value_from: value_from = ''
                            if not value_to: value_to = ''
                        audit_trail_vals = {'candidate_id': self_obj.id, 'company_id': self_obj.company_id.id, 'field_description': field_description, 'value_from': value_from, 'value_to': value_to if value_to != False or ttype == 'boolean' else '', 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', '')}
                        if value_from == '' and value_to == '':
                            pass
                        else:
                            candidate_audit_trail.create(audit_trail_vals)
                value_from = False
                value_to = False
                field_description = False
        return True

    def unlink(self):
        if self:
            for data in self:
                self.env['candidate.audit.trail'].create({'candidate_id': data.id, 'field_description': data.first_name + '(s) Candidate Profile has been deleted', 'value_from': '', 'value_to': '', 'last_modified_datetime': datetime.datetime.utcnow(), 'remarks': '', 'company_id': data.company_id.id, })
        res = super(candidate_profile, self).unlink()
        return res


class candidate_audit_trail(models.Model):
    _name = "candidate.audit.trail"
    _description = "Candidate Audit Trail"
    _rec_name = 'candidate_id'
    _order = 'last_modified_datetime desc'

    candidate_id = fields.Many2one("candidate.profile", "Candidate", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict')
    field_description = fields.Char(string='Field Description', index=True)
    field_code = fields.Char("Field Code", index=True)
    value_from = fields.Char(string='Value From')
    value_to = fields.Char(string='Value To')
    last_modified_datetime = fields.Datetime(string='Updated Date Time')
    remarks = fields.Text(string='Remarks')


class candidate_increment_letter_data(models.Model):
    _name = 'candidate.increment.letter.data'
    _description = "Candidate Increment Letter Data"

    candidate_id = fields.Many2one("candidate.profile", "Candidate", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    effective_date = fields.Date("Effective Date")
    fiscalyear_id = fields.Many2one("account.fiscalyear", required=True)
    status = fields.Selection([('Initiated', 'Initiated'), ('Approved', 'Approved'), ('Rejected', 'Rejected')], default='Initiated')
    notice = fields.Text("Notice")
    employee_designation = fields.Char("Employee Designation")
    employee_location = fields.Char("Employee Location")
    template_id = fields.Many2one("email.template", "Email Template")
    document_signature = fields.Text("Document Signature")
    increment_component_data = fields.Text("Increment Component Data")
    active = fields.Boolean("Active", default=True)
    type = fields.Selection(INCREMENT_LETTER_TYPE, "Type", default='Offer Letter', required=True)
    is_current_salary_structure = fields.Boolean("Is Current Salary Structure", default=False)

    def unlink(self):
        if self:
            for data in self:
                self.env['candidate.audit.trail'].create({'candidate_id': data.candidate_id.id, 'field_description': data.candidate_id.first_name + '(s) Salary Details has been deleted', 'value_from': '', 'value_to': '', 'last_modified_datetime': datetime.datetime.utcnow(), 'remarks': '', 'company_id': data.candidate_id.company_id.id, })
        res = super(candidate_increment_letter_data, self).unlink()
        return res

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        result = super(candidate_increment_letter_data, self).read(fields=fields, load=load)
        for res in result:
            if 'effective_date' in res and res['effective_date']:
                res['effective_date'] = res['effective_date'].strftime("%d/%m/%Y")
        return result

    @api.model
    def create(self, vals):
        if 'type' in vals and vals['type'] and vals['type'] == 'Offer Letter':
            vals['is_current_salary_structure'] = True
            vals['status'] = 'Approved'
            vals['active'] = True
        res = super(candidate_increment_letter_data, self).create(vals)
        self.env['candidate.audit.trail'].create({'candidate_id': res.candidate_id.id, 'company_id': res.candidate_id.company_id.id, 'field_description': res.candidate_id.first_name + ' Candidate Salary Details has been added', 'value_from': '', 'value_to': '', 'last_modified_datetime': datetime.datetime.utcnow(), })
        return res

    @api.model
    def save_candidate_salary_data(self, data):
        # data['status'] = 'Approved'
        if 'effective_date' in data:
            if data['effective_date']:
                data['effective_date'] = datetime.datetime.strptime(data['effective_date'], "%d/%m/%Y")
            else:
                data['effective_date'] = False
        fiscalyearObj = self.env['account.fiscalyear'].get_current_fiscalyear(exception=False)
        if fiscalyearObj:
            data['fiscalyear_id'] = fiscalyearObj.id
        else:
            raise ValidationError(_("Fiscal Year - {0} doesn't exist.".format(fiscalyearObj.code)))
        docSignObj = self.env['employee.document.signature'].search([('active', '=', True)], order='create_date DESC', limit=1)
        if docSignObj:
            data['document_signature'] = docSignObj.signature
        else:
            data['document_signature'] = self.env.user.signature or self.env.user.partner_id.name

        if 'increment_component_data' in data and data['increment_component_data']:
            for increment_data in data['increment_component_data']:
                if 'payslip_component' in increment_data and increment_data['payslip_component'] and 'amount' in increment_data and increment_data['amount']:
                    increment_component_obj = self.env['increment.letter.components'].search([('id', '=', int(increment_data['payslip_component'][0]))])
                    increment_data['payslip_component'].append(increment_component_obj.sequence)
                    data['x_' + self.env.company.alias_name.lower() + '_' + increment_data['payslip_component'][1].lower().replace(" ", "_")] = float(increment_data['amount'])
        if 'id' in data and data['id']:
            candidate_increment_letter_Obj = self.env['candidate.increment.letter.data'].with_context(active_test=False).browse(int(data['id']))
            if candidate_increment_letter_Obj:
                candidate_increment_letter_Obj.write(data)
        else:
            self.env['candidate.increment.letter.data'].create(data)
        return True

    @api.model
    def get_candidate_salary_details(self, data):
        if 'is_authentication_required' in data and data['is_authentication_required']:
            # base64_password = data['password']
            # base64_bytes = base64_password.encode()
            # password_bytes = base64.b64decode(base64_bytes)
            # password = password_bytes.decode()
            # self.env['res.users']._check_credentials(password, {'interactive': False})
            self.env['res.users']._check_credentials(data['password'], {'interactive': False})
        salary_data = []
        if 'candidate_id' in data and data['candidate_id']:
            salary_data = self.env['candidate.increment.letter.data'].with_context(active_test=False).search_read([('candidate_id', '=', data['candidate_id'])], fields=[], order='effective_date desc', limit=1)
            for data in salary_data:
                if 'increment_component_data' in data and data['increment_component_data']:
                    data['increment_component_data'] = json.loads(data['increment_component_data'].replace("'", '"'))
                    for increment_component_data in data['increment_component_data']:
                        increment_component_obj = self.env['increment.letter.components'].search([('id', '=', int(increment_component_data['payslip_component'][0]))])
                        increment_component_data['payslip_component'].append(increment_component_obj.display_name)
                    data['increment_component_data'] = sorted(data['increment_component_data'], key=lambda d: d['payslip_component'][2])
                else:
                    data['increment_component_data'] = []
                if 'notice' in data and data['notice']:
                    data['notice'] = json.loads(data['notice'].replace("'", '"'))
                else:
                    data['notice'] = []
        salary_data = salary_data[0] if salary_data else []
        return salary_data


class candidate_supporting_documents(models.Model):
    _name = 'candidate.supporting.documents'
    _description = "Candidate Supporting Documents"

    candidate_id = fields.Many2one("candidate.profile", "Candidate", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    document_file = fields.Binary("Document File")
    document_file_name = fields.Char("Document File Name")
    document_type_id = fields.Many2one("document.type", "Document Type")

    def unlink(self):
        if self:
            for data in self:
                self.env['candidate.audit.trail'].create({'candidate_id': data.candidate_id.id, 'field_description': data.candidate_id.first_name + '(s) ' + data.document_type_id.name + ' Document File has been deleted', 'value_from': '', 'value_to': '', 'last_modified_datetime': datetime.datetime.utcnow(), 'remarks': '', 'company_id': data.candidate_id.company_id.id, })
        res = super(candidate_supporting_documents, self).unlink()
        return res

    @api.model
    def get_candidate_supporting_document_details(self, data):
        if 'candidate_id' in data and data['candidate_id']:
            candidate_profile_id = data['candidate_id']
            candidate_supporting_documents = self.env['candidate.supporting.documents'].search_read([('candidate_id', '=', int(candidate_profile_id))], fields=['document_file_name', 'document_type_id', 'candidate_id', 'id'])
            # for doc in candidate_supporting_documents:
            #     doc.update({'document_file_details': {'file_name':doc['document_file_name'],
            #           'file_size': '%.2f'%float((doc['document_file_size']/1000)/1000),
            #           'file_type':doc['document_file_name'].split('.')[-1].lower(),
            #           'model':'candidate.supporting.documents',
            #           'id':int(doc['id'])}})
            return candidate_supporting_documents
        return []

    @api.model
    def download_document_file_data(self, record_id):
        filename = self.env['candidate.supporting.documents'].search([('id', '=', int(record_id))])
        filecontent = self.env['ir.attachment'].search_read([('res_model', '=', 'candidate.supporting.documents'), ('res_id', '=', int(record_id)), ('res_field', '=', 'document_file')], ['raw'])
        if filename and filecontent and len(filecontent):
            filecontent = base64.b64encode(filecontent[0]['raw']).decode()
            return {'filecontent': filecontent, 'filename': filename.document_file_name}
        return {'filecontent': False}

    @api.model
    def get_document_file_data(self, data):
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'candidate.supporting.documents'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', data['doc_name'])], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        result = super(candidate_supporting_documents, self).read(fields=fields, load=load)
        for res in result:
            if 'document_file' in res and res['document_file']:
                res['document_file'] = res['document_file'].decode()
            if 'id' in res and res['id']:
                res['document_file_size'] = self.env['ir.attachment'].sudo().search_read([('res_model', '=', 'candidate.supporting.documents'), ('res_id', '=', int(res['id'])), ('res_field', '=', 'document_file')], ['file_size'])
                res['document_file_size'] = res['document_file_size'][0]['file_size'] if res['document_file_size'] and res['document_file_size'][0] else ''
        return result

    @api.model
    def create(self, vals):
        last_modified_datetime = datetime.datetime.utcnow()
        res = super(candidate_supporting_documents, self).create(vals)
        self.env['candidate.audit.trail'].create({'candidate_id': res.candidate_id.id, 'field_description': res.candidate_id.first_name + '(s) ' + res.document_type_id.name + ' Document File has been added as Supporting Document', 'value_from': '', 'value_to': '', 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', ''), 'company_id': res.candidate_id.company_id.id, })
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
        candidate_ids = []
        is_document_type_duplicated = {}
        if documents_data and len(documents_data) > 1:
            is_document_type_duplicated = self.check_duplicate_document_type(documents_data)
        if 'status' in is_document_type_duplicated and not is_document_type_duplicated['status']:
            return is_document_type_duplicated
        else:
            for data in documents_data:
                if 'clear_data' in data and data['clear_data']:
                    candidate_ids.append(int(data['candidate_id']))
                else:
                    candidate_ids.append(int(data['candidate_id']))
                    if 'id' in data and data['id']:
                        self.env['candidate.supporting.documents'].browse(int(data['id'])).write(data)
                        linked_doc_ids.append(int(data['id']))
                    else:
                        supportingDocObj = self.env['candidate.supporting.documents'].create(data)
                        linked_doc_ids.append(supportingDocObj.id)
            self.env['candidate.supporting.documents'].search([('candidate_id', 'in', candidate_ids), ('id', 'not in', linked_doc_ids)]).unlink()
            return {'status': True}


class candidate_offer_letter(models.Model):
    _name = 'candidate.offer.letter'
    _description = "Candidate Offer Letter"
    _order = 'create_date desc'

    candidate_id = fields.Many2one("candidate.profile", "Candidate", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    offer_letter_file = fields.Binary("Offer Letter File")
    offer_letter_file_name = fields.Char("Offer Letter File Name")
    offer_letter_template_id = fields.Many2one("email.template", "Offer Letter Template Id")
    is_active = fields.Boolean('Active', default=True)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        ids = self.ids
        cr = self.env.cr
        context = self.env.context
        result = super(candidate_offer_letter, self).read(fields=fields, load=load)
        for res in result:
            if 'offer_letter_file' in res and res['offer_letter_file']:
                res['offer_letter_file'] = res['offer_letter_file'].decode()
            if 'id' in res and res['id']:
                res['offer_letter_file_size'] = self.env['ir.attachment'].sudo().search_read([('res_model', '=', 'candidate.offer.letter'), ('res_id', '=', int(res['id'])), ('res_field', '=', 'offer_letter_file')], ['file_size'])
                res['offer_letter_file_size'] = res['offer_letter_file_size'][0]['file_size'] if res['offer_letter_file_size'] and res['offer_letter_file_size'][0] else ''
        return result

    @api.model
    def create(self, vals):
        cr = self.env.cr
        uid = self.env.user.id
        last_modified_datetime = datetime.datetime.utcnow()
        res = super(candidate_offer_letter, self).create(vals)
        self.env['candidate.audit.trail'].create({'candidate_id': res.candidate_id.id, 'field_description': res.candidate_id.first_name + '(s) Offer Letter has been generated', 'value_from': '', 'value_to': '', 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', ''), 'company_id': res.candidate_id.company_id.id, })
        return res

    @api.model
    def generate_candidate_offer_letter(self, offer_letter_template_id, candidate_id):
        cr = self._cr
        data = {}
        mail_corres_obj = self.env['employee.mail.correspondence']
        context = dict(self.env.context)
        options = {'page-size': 'Letter', 'margin-top': '0.75in', 'margin-right': '0.75in', 'margin-bottom': '0.75in', 'margin-left': '0.75in', 'encoding': "UTF-8", 'no-outline': None}
        pdf_list = []
        if offer_letter_template_id and candidate_id:
            data['candidate_id'] = int(candidate_id)
            data['offer_letter_template_id'] = int(offer_letter_template_id)
            dataObj = {}
            candidateIncrementLetterObj = self.env['candidate.increment.letter.data'].with_context(active_test=False).search([('candidate_id', '=', int(candidate_id))])
            candidateSalaryObj = self.env['candidate.increment.letter.data'].with_context(active_test=False).search_read([('candidate_id', '=', int(candidate_id))], fields=[], order='effective_date desc', limit=1)
            if not candidateSalaryObj:
                return False
            offerLetterTemplate = self.env['email.template'].browse(int(offer_letter_template_id))
            email_body = offerLetterTemplate.email_body
            offerLetterTemplateName = offerLetterTemplate.name
            dataObj.update({'incrementObj': candidateIncrementLetterObj, 'candObj': candidateIncrementLetterObj.candidate_id})
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, offerLetterTemplateName)
            if 'o_report_layout_standard' in email_body:
                IrConfig = self.env['ir.config_parameter'].sudo()
                base_url = IrConfig.get_param('report.url') or IrConfig.get_param('web.base.url')
                email_body = """<!DOCTYPE html>
                        <html web-base-url=""""" + base_url + """"">
                            <head>
                                <meta charset="utf-8"/>
                                <meta name="viewport" content="initial-scale=1"/>
                                <title>Xploria Offer/Appointment Letter</title>
                            </head>
                            <body class="container">
                                <div id="wrapwrap">
                                    <main> """ + email_body + """</main>
                                </div>
                            </body>
                        </html>"""
                email_body = email_body.replace("&nbsp;", ' ')
                bodies, html_ids, header, footer, specific_paperformat_args = self.env['ir.actions.report'].sudo().with_context(context)._prepare_html(email_body)
                logging.info("bodies")
                logging.info(bodies[0].decode())
                # specific_paperformat_args = {'data-report-margin-bottom': '20mm', 'data-report-margin-right': '5mm', 'data-report-margin-left': '5mm', 'data-report-margin-top': '35mm', "data-report-header-spacing": 32, 'data-report-dpi': '96', }
                specific_paperformat_args = {'page-size': 'Letter', 'data-report-margin-top': '25mm', 'data-report-margin-right': '22mm', 'data-report-margin-bottom': '35mm', 'data-report-margin-left': '22mm', "data-report-header-spacing": 20, 'data-report-dpi': '96'}
                pdf_content = self.env['ir.actions.report']._run_wkhtmltopdf(bodies, header=header, footer=footer, landscape=False, specific_paperformat_args=specific_paperformat_args, set_viewport_size=False)
            else:
                email_body = "<meta charset='UTF-8'/><div style='font-family: Calibri !important;'>" + email_body + "</div>"
                email_body = email_body.replace("&nbsp;", ' ')
                specific_paperformat_args = {'page-size': 'Letter', 'margin-top': '0.75in', 'margin-right': '2in', 'margin-bottom': '0.75in', 'margin-left': '2in', 'encoding': "UTF-8", 'no-outline': None}
                pdf_content = self.env['ir.actions.report']._run_wkhtmltopdf([email_body.encode()], landscape=context.get('landscape'), specific_paperformat_args=specific_paperformat_args, set_viewport_size=context.get('set_viewport_size'), )
            pdf_list.append(pdf_content)
            merged_pdfs = merge_pdf(pdf_list)
            if candidateIncrementLetterObj.candidate_id.middle_name and candidateIncrementLetterObj.candidate_id.last_name:
                employee_full_name = candidateIncrementLetterObj.candidate_id.first_name + '_' + candidateIncrementLetterObj.candidate_id.middle_name + '_' + candidateIncrementLetterObj.candidate_id.last_name
            elif candidateIncrementLetterObj.candidate_id.last_name:
                employee_full_name = candidateIncrementLetterObj.candidate_id.first_name + '_' + candidateIncrementLetterObj.candidate_id.last_name
            else:
                employee_full_name = candidateIncrementLetterObj.candidate_id.first_name

            data['offer_letter_file_name'] = employee_full_name + "_Offer_Letter.pdf"
            data['offer_letter_file'] = base64.b64encode(merged_pdfs)
            offerLetterObj = self.env['candidate.offer.letter'].search([('candidate_id', '=', int(candidate_id))])
            if offerLetterObj:
                offerLetterObj.write({'is_active': False})
            self.env['candidate.offer.letter'].create(data).id
        return True

    @api.model
    def get_candidate_offer_letter_details(self, data):
        if 'candidate_id' in data and data['candidate_id']:
            candidate_id = data['candidate_id']
            candidateOfferLetterObj = self.env['candidate.offer.letter'].search_read([('candidate_id', '=', int(candidate_id)), ('is_active', '=', True)], fields=['offer_letter_file_name', 'id'])
            # candidateOfferLetterObj = candidateOfferLetterObj[0] if candidateOfferLetterObj else []
            # for doc in candidateOfferLetterObj:
            #     doc.update({'offer_letter_file_details': {'file_name':doc['offer_letter_file_name'],
            #           'file_size': '%.2f'%float((doc['offer_letter_file_size']/1000)/1000),
            #           'file_type':doc['offer_letter_file_name'].split('.')[-1].lower(),
            #           'model':'candidate.offer.letter',
            #           'id':int(doc['id'])}})
            return candidateOfferLetterObj
        return []

    @api.model
    def download_candidate_offer_letter(self, record_id):
        cr = self.env.cr
        uid = self.env.user.id
        filename = self.env['candidate.offer.letter'].search([('id', '=', int(record_id))])
        filecontent = self.env['ir.attachment'].search_read([('res_model', '=', 'candidate.offer.letter'), ('res_id', '=', int(record_id)), ('res_field', '=', 'offer_letter_file')], ['raw'])
        if filename and filecontent and len(filecontent):
            filecontent = base64.b64encode(filecontent[0]['raw']).decode()
            return {'filecontent': filecontent, 'filename': filename.offer_letter_file_name}
        return {'filecontent': False}

    @api.model
    def load_candidate_offer_letter_file_email(self, record_id):
        cr = self.env.cr
        uid = self.env.user.id
        fileDetails = self.env['candidate.offer.letter'].search_read([('id', '=', int(record_id))], fields=['offer_letter_file_name', 'id'])
        fileDetails = fileDetails[0] if fileDetails else []
        filecontent = self.env['ir.attachment'].search_read([('res_model', '=', 'candidate.offer.letter'), ('res_id', '=', int(record_id)), ('res_field', '=', 'offer_letter_file')], ['raw'])
        if fileDetails and filecontent and len(filecontent):
            filecontent = base64.b64encode(filecontent[0]['raw']).decode()
            return {'filecontent': filecontent, 'fileDetails': fileDetails}
        return {'filecontent': False}

    @api.model
    def get_document_file_data(self, data):
        cr = self.env.cr
        uid = self.env.user.id
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'candidate.offer.letter'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', 'offer_letter_file')], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}


class candidate_appointment_letter(models.Model):
    _name = 'candidate.appointment.letter'
    _description = "Candidate Appointment Letter"
    _order = 'create_date desc'

    candidate_id = fields.Many2one("candidate.profile", "Candidate", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    appointment_letter_file = fields.Binary("Appointment Letter File")
    appointment_letter_file_name = fields.Char("Appointment Letter File Name")
    appointment_letter_template_id = fields.Many2one("email.template", "Appointment Letter Template Id")
    is_active = fields.Boolean('Active', default=True)

    def read(self, fields=None, offset=0, limit=0, load='_classic_read'):
        ids = self.ids
        cr = self.env.cr
        context = self.env.context
        result = super(candidate_appointment_letter, self).read(fields=fields, load=load)
        for res in result:
            if 'appointment_letter_file' in res and res['appointment_letter_file']:
                res['appointment_letter_file'] = res['appointment_letter_file'].decode()
            if 'id' in res and res['id']:
                res['appointment_letter_file_size'] = self.env['ir.attachment'].sudo().search_read([('res_model', '=', 'candidate.appointment.letter'), ('res_id', '=', int(res['id'])), ('res_field', '=', 'appointment_letter_file')], ['file_size'])
                res['appointment_letter_file_size'] = res['appointment_letter_file_size'][0]['file_size'] if res['appointment_letter_file_size'] and res['appointment_letter_file_size'][0] else ''
        return result

    @api.model
    def create(self, vals):
        cr = self.env.cr
        uid = self.env.user.id
        last_modified_datetime = datetime.datetime.utcnow()
        res = super(candidate_appointment_letter, self).create(vals)
        self.env['candidate.audit.trail'].create({'candidate_id': res.candidate_id.id, 'field_description': res.candidate_id.first_name + '(s) Appointment Letter has been generated', 'value_from': '', 'value_to': '', 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', ''), 'company_id': res.candidate_id.company_id.id, })
        return res

    @api.model
    def generate_candidate_appointment_letter(self, appointment_letter_template_id, candidate_id):
        cr = self._cr
        data = {}
        mail_corres_obj = self.env['employee.mail.correspondence']
        context = dict(self.env.context)
        options = {'page-size': 'Letter', 'margin-top': '0.75in', 'margin-right': '0.75in', 'margin-bottom': '0.75in', 'margin-left': '0.75in', 'encoding': "UTF-8", 'no-outline': None}
        pdf_list = []
        if appointment_letter_template_id and candidate_id:
            data['candidate_id'] = int(candidate_id)
            data['appointment_letter_template_id'] = int(appointment_letter_template_id)
            dataObj = {}
            candidateIncrementLetterObj = self.env['candidate.increment.letter.data'].with_context(active_test=False).search([('candidate_id', '=', int(candidate_id))])
            candidateSalaryObj = self.env['candidate.increment.letter.data'].with_context(active_test=False).search_read([('candidate_id', '=', int(candidate_id))], fields=[], order='effective_date desc', limit=1)
            if not candidateSalaryObj:
                return False
            appointmentLetterTemplate = self.env['email.template'].browse(int(appointment_letter_template_id))
            email_body = appointmentLetterTemplate.email_body
            appointmentLetterTemplateName = appointmentLetterTemplate.name
            dataObj.update({'incrementObj': candidateIncrementLetterObj, 'candObj': candidateIncrementLetterObj.candidate_id})
            email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, appointmentLetterTemplateName)
            # if "Windows" in platform.system():
            #     dir = os.path.dirname(__file__)
            #     bin_path=tools.config['bin_path']
            #     bin_path=bin_path.replace('\\','\\\\')
            #     bin_path=bin_path.strip()+"\\\\wkhtmltopdf.exe"
            #     path_wkthmltopdf = os.path.join(bin_path).encode('utf-8')
            #     config = pdfkit.configuration(wkhtmltopdf=path_wkthmltopdf)
            #     pdf_content = pdfkit.from_string(email_body,options=options, configuration=config)
            # else:
            #     pdf_content = pdfkit.from_string(email_body,options=options)
            email_body = "<meta charset='UTF-8'/><div style='font-family: Calibri !important;'>" + email_body + "</div>"
            email_body = email_body.replace("&nbsp;", ' ')
            specific_paperformat_args = {'page-size': 'Letter', 'margin-top': '0.75in', 'margin-right': '2in', 'margin-bottom': '0.75in', 'margin-left': '2in', 'encoding': "UTF-8", 'no-outline': None}
            pdf_content = self.env['ir.actions.report']._run_wkhtmltopdf([email_body.encode()], landscape=context.get('landscape'), specific_paperformat_args=specific_paperformat_args, set_viewport_size=context.get('set_viewport_size'), )
            pdf_list.append(pdf_content)
            merged_pdfs = merge_pdf(pdf_list)
            if candidateIncrementLetterObj.candidate_id.middle_name and candidateIncrementLetterObj.candidate_id.last_name:
                employee_full_name = candidateIncrementLetterObj.candidate_id.first_name + '_' + candidateIncrementLetterObj.candidate_id.middle_name + '_' + candidateIncrementLetterObj.candidate_id.last_name
            elif candidateIncrementLetterObj.candidate_id.last_name:
                employee_full_name = candidateIncrementLetterObj.candidate_id.first_name + '_' + candidateIncrementLetterObj.candidate_id.last_name
            else:
                employee_full_name = candidateIncrementLetterObj.candidate_id.first_name

            data['appointment_letter_file_name'] = employee_full_name + "_Appointment_Letter.pdf"
            data['appointment_letter_file'] = base64.b64encode(merged_pdfs)
            appointmentLetterObj = self.env['candidate.appointment.letter'].search([('candidate_id', '=', int(candidate_id))])
            if appointmentLetterObj:
                appointmentLetterObj.write({'is_active': False})
            self.env['candidate.appointment.letter'].create(data).id
        return True

    @api.model
    def get_candidate_appointment_letter_details(self, data):
        if 'candidate_id' in data and data['candidate_id']:
            candidate_id = data['candidate_id']
            candidateappointmentLetterObj = self.env['candidate.appointment.letter'].search_read([('candidate_id', '=', int(candidate_id)), ('is_active', '=', True)], fields=['appointment_letter_file_name', 'id'])
            # candidateappointmentLetterObj = candidateappointmentLetterObj[0] if candidateappointmentLetterObj else []
            # for doc in candidateappointmentLetterObj:
            #     doc.update({'appointment_letter_file_details': {'file_name':doc['appointment_letter_file_name'],
            #           'file_size': '%.2f'%float((doc['appointment_letter_file_size']/1000)/1000),
            #           'file_type':doc['appointment_letter_file_name'].split('.')[-1].lower(),
            #           'model':'candidate.appointment.letter',
            #           'id':int(doc['id'])}})
            return candidateappointmentLetterObj
        return []

    @api.model
    def download_candidate_appointment_letter(self, record_id):
        cr = self.env.cr
        uid = self.env.user.id
        filename = self.env['candidate.appointment.letter'].search([('id', '=', int(record_id))])
        filecontent = self.env['ir.attachment'].search_read([('res_model', '=', 'candidate.appointment.letter'), ('res_id', '=', int(record_id)), ('res_field', '=', 'appointment_letter_file')], ['raw'])
        if filename and filecontent and len(filecontent):
            filecontent = base64.b64encode(filecontent[0]['raw']).decode()
            return {'filecontent': filecontent, 'filename': filename.appointment_letter_file_name}
        return {'filecontent': False}

    @api.model
    def load_candidate_appointment_letter_file_email(self, record_id):
        cr = self.env.cr
        uid = self.env.user.id
        fileDetails = self.env['candidate.appointment.letter'].search_read([('id', '=', int(record_id))], fields=['appointment_letter_file_name', 'id'])
        fileDetails = fileDetails[0] if fileDetails else []
        filecontent = self.env['ir.attachment'].search_read([('res_model', '=', 'candidate.appointment.letter'), ('res_id', '=', int(record_id)), ('res_field', '=', 'appointment_letter_file')], ['raw'])
        if fileDetails and filecontent and len(filecontent):
            filecontent = base64.b64encode(filecontent[0]['raw']).decode()
            return {'filecontent': filecontent, 'fileDetails': fileDetails}
        return {'filecontent': False}

    @api.model
    def get_document_file_data(self, data):
        cr = self.env.cr
        uid = self.env.user.id
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'candidate.appointment.letter'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', 'appointment_letter_file')], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}


class candidate_mail_correspondence_attachment(models.Model):
    _name = 'candidate.mail.correspondence.attachment'
    _description = "Candidate Mail Correspondence Attachments"

    name = fields.Char(string='File Name', required=True)
    attachment_file = fields.Binary(string='File Content')
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict', default=lambda self: self.env.company)
    correspondence_id = fields.Many2one('candidate.mail.correspondence', 'Correspondence')


class candidate_mail_correspondence(models.Model):
    _name = 'candidate.mail.correspondence'
    _description = "Candidate Mail Correspondence"

    candidate_id = fields.Many2one("candidate.profile", "Candidate", required=True, ondelete='cascade', index=True)
    company_id = fields.Many2one('res.company', "Company", required=True, ondelete='restrict')
    mail_sender = fields.Char(string='Sender', required=True)
    mail_subject = fields.Char(string='Subject')
    mail_body = fields.Text(string='Body')
    mail_to = fields.Char(string='To', required=True)
    mail_cc = fields.Char(string='Cc')
    mail_date_sent = fields.Datetime(string='Date Sent', required=True)
    state = fields.Selection([('outgoing', 'Outgoing'), ('incoming', 'Incoming')], "State", default="outgoing")
    attachments = fields.One2many('candidate.mail.correspondence.attachment', 'correspondence_id', string='Attachments')

    @api.model
    def get_offer_letter_mail_template_details(self, candidate_id):
        cr = self.env.cr
        # search_filter = []
        data = {}
        # email_data = {}
        cr.execute("""SELECT key, value FROM ir_config_parameter WHERE key = 'email.attachment.count.limit' """)
        email_attachment_file_count_limit = cr.fetchone()
        email_attachment_file_count_limit = email_attachment_file_count_limit[1] if email_attachment_file_count_limit else 1

        data['candObj'] = self.env['candidate.profile'].browse(int(candidate_id))
        email_data = self.get_offer_letter_email_parse(data)

        cr.execute("""SELECT key, value FROM ir_config_parameter WHERE key = 'PMO MAIL' """)
        pmo_email = cr.fetchone()
        pmo_email = pmo_email[1] if pmo_email else ''
        return {'email_data': email_data, 'email_attachment_file_count_limit': email_attachment_file_count_limit, 'email_cc': pmo_email}

    @api.model
    def get_appointment_letter_mail_template_details(self, candidate_id):
        cr = self.env.cr
        # search_filter = []
        data = {}
        # email_data = {}
        cr.execute("""SELECT key, value FROM ir_config_parameter WHERE key = 'email.attachment.count.limit' """)
        email_attachment_file_count_limit = cr.fetchone()
        email_attachment_file_count_limit = email_attachment_file_count_limit[1] if email_attachment_file_count_limit else 1

        data['candObj'] = self.env['candidate.profile'].browse(int(candidate_id))
        email_data = self.get_appointment_letter_email_parse(data)

        cr.execute("""SELECT key, value FROM ir_config_parameter WHERE key = 'PMO MAIL' """)
        pmo_email = cr.fetchone()
        pmo_email = pmo_email[1] if pmo_email else ''
        return {'email_data': email_data, 'email_attachment_file_count_limit': email_attachment_file_count_limit, 'email_cc': pmo_email}

    @api.model
    def get_appointment_letter_email_parse(self, data):
        cr = self.env.cr
        appointment_letter_email_subject = ''
        mail_corres_obj = self.env['employee.mail.correspondence']
        appointmentLetterMailTemplate = self.env['email.template'].search([('name', '=', 'Appointment Letter Mail Format')])
        if appointmentLetterMailTemplate:
            email_subject = appointmentLetterMailTemplate.email_subject
            email_body = appointmentLetterMailTemplate.email_body
            appointmentLetterMailTemplateName = appointmentLetterMailTemplate.name
            dataObj = {'candObj': data['candObj']}
            appointment_letter_email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, appointmentLetterMailTemplateName)
            appointment_letter_email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, appointmentLetterMailTemplateName)
            return {'appointment_letter_email_subject': appointment_letter_email_subject, 'appointment_letter_email_body': appointment_letter_email_body}
        else:
            raise UserError(_('Please Configure Email Template with Name "Appointment Letter Mail Format"'))

    @api.model
    def get_offer_letter_email_parse(self, data):
        cr = self.env.cr
        offer_letter_email_subject = ''
        mail_corres_obj = self.env['employee.mail.correspondence']
        offerLetterMailTemplate = self.env['email.template'].search([('name', '=', 'Offer Letter Mail Format')])
        if offerLetterMailTemplate:
            email_subject = offerLetterMailTemplate.email_subject
            email_body = offerLetterMailTemplate.email_body
            offerLetterMailTemplateName = offerLetterMailTemplate.name
            dataObj = {'candObj': data['candObj']}
            offer_letter_email_subject = mail_corres_obj.getEmailDataParsed(email_subject or '', dataObj, offerLetterMailTemplateName)
            offer_letter_email_body = mail_corres_obj.getEmailDataParsed(email_body or '', dataObj, offerLetterMailTemplateName)
            return {'offer_letter_email_subject': offer_letter_email_subject, 'offer_letter_email_body': offer_letter_email_body}
        else:
            raise UserError(_('Please Configure Email Template with Name "Offer Letter Mail Format"'))

    @api.model
    def send_mail_candidate(self, data):
        cr = self.env.cr
        if data:
            SENDER_ID = 'Xploria Admin'
            cr.execute("select id, smtp_user from ir_mail_server where name = 'Xploria Admin'")
            mail_server_result = cr.fetchone()
            # sender_details = self.get_admin_email()
            emailIDs = []
            candidate_obj_email_ids = self.env['candidate.profile'].sudo().search_read([('personal_email', '=', data.get('email_to'))], fields=['name', 'personal_email'])
            for employee_mail in candidate_obj_email_ids:
                emailIDs.append(tools.formataddr((employee_mail['name'], employee_mail['personal_email'] or u"False")))
            if mail_server_result:  # and sender_details:
                mail_server = mail_server_result[0]
                sender_name = mail_server_result[1]
                # user_sender_email  = self.env.user.partner_id.email
                user_sender_email = sender_name  # sender_details['email_from']
                candidate_obj = self.env['candidate.profile'].browse(int(data.get('candidate_id')))
                email_body = data.get('email_body')
                email_body = email_body.replace('disabled="true"', '')
                try:
                    mail_obj = self.env['mail.mail']
                    mail_ids = []
                    cr.execute("""SELECT key, value FROM ir_config_parameter WHERE key = 'custom.email.address' """)
                    custom_email_address = cr.dictfetchone()
                    if custom_email_address:
                        custom_email_address = custom_email_address['value']
                    else:
                        custom_email_address = "Xploria Admin"
                    values = {
                        'state': 'outgoing', 'auto_delete': 'TRUE', 'subject': data.get('email_subject') or '',
                        'body_html': email_body, 'email_to': emailIDs,  # data.get('email_to'),
                        'email_cc': data.get('email_cc') or '',  # 'email_cc':sender_details['email_cc'],
                        'email_from': tools.formataddr((custom_email_address, sender_name or u"False")),
                        'mail_server_id': mail_server, 'reply_to': user_sender_email, }

                    # date = datetime.datetime.now()
                    current_time = datetime.datetime.now()
                    mail_id = mail_obj.sudo().create(values)
                    # mail_id.send()
                    mail_new_obj = mail_obj.browse(mail_id.id)
                    ir_attachment = self.env['ir.attachment']
                    attachments = []
                    attachment_ids = []
                    correspondence_attachment = []
                    #                 if data.get('template')!= 0:
                    #                     for doc in self.env['email.template'].browse(int(data.get('template'))).attachments:
                    #                         if doc.status =='Enabled':
                    #                             attachments.append((doc.name,doc.attachment_file))
                    #                             correspondence_attachment.append({'name':doc.name,'attachment_file':doc.attachment_file})
                    for file in data.get('attachment'):
                        attachments.append((file.get('file_name'), file.get('file_content')))
                        correspondence_attachment.append({'name': file.get('file_name'), 'attachment_file': file.get('file_content')})
                    for attachment in attachments:
                        attachment_data = {
                            'name': attachment[0],  # 'datas_fname': attachment[0],
                            'datas': attachment[1], 'res_model': 'mail.message',
                            'res_id': mail_new_obj.mail_message_id.id, }
                        attachment_ids.append(ir_attachment.create(attachment_data).id)
                    if attachment_ids:
                        values['attachment_ids'] = [(6, 0, attachment_ids)]
                        mail_id.write({'attachment_ids': [(6, 0, attachment_ids)]})
                    mail_ids += [mail_id, ]
                    mail_obj.send(mail_ids)

                    curr_mail_correspondence = {"candidate_id": candidate_obj.id, "mail_sender": user_sender_email, "mail_subject": data.get('email_subject') or '', "mail_body": data.get('email_body'), "mail_to": data.get('email_to'), "mail_cc": data.get('email_cc', ''), "mail_date_sent": current_time, "company_id": candidate_obj.company_id.id}
                    curr_id = self.create(curr_mail_correspondence)
                    # curr_id.write()
                    correspondence_attachment_ids = []
                    if correspondence_attachment:
                        for c_attachment in correspondence_attachment:
                            c_id = self.env['candidate.mail.correspondence.attachment'].create(c_attachment).id
                            correspondence_attachment_ids.append(c_id)
                        curr_id.write({"attachments": [(6, 0, correspondence_attachment_ids)]})
                    if candidate_obj.is_intern:
                        if data.get('type') == 'appointment':
                            candidate_obj.write({'status': 'Submitted'})
                    else:
                        if data.get('type') == 'offer':
                            candidate_obj.write({'status': 'Submitted'})
                    return True
                except Exception as e:
                    logging.info(e)
                    logging.info(traceback.format_exc())
                    return False
            else:
                logging.info("Mail Server not configured")
                logging.info(traceback.format_exc())
        return False


class candidate_education_details(models.Model):
    _name = 'candidate.education.details'
    _description = "Candidate Education Details"
    _rec_name = 'institute_name'

    candidate_id = fields.Many2one("candidate.profile", "Candidate", required=True, ondelete='cascade', index=True)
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
        result = super(candidate_education_details, self).read(fields=fields, load=load)
        for edu_data in result:
            if 'education_document_file' in edu_data and edu_data['education_document_file']:
                edu_data['education_document_file'] = edu_data['education_document_file'].decode()
        return result

    @api.model
    def read_education_data(self, data):
        return_data = self.env['candidate.education.details'].search_read([('candidate_id', '=', int(data['candidate_id']))], order='year_of_passing desc', fields=['education_certificate_file_name', 'education_certificate_file_size', 'education_document_file_name', 'education_document_file_size', 'id', 'candidate_id', 'institute_name', 'degree', 'specialization', 'marks_obtained', 'university_name', 'education_type', 'year_of_passing', 'from_date', 'to_date'])
        return return_data

    @api.model
    def create(self, vals):
        uid = self.env.user.id
        last_modified_datetime = datetime.datetime.utcnow()
        res = super(candidate_education_details, self).create(vals)
        self.env['candidate.audit.trail'].create({'candidate_id': res.candidate_id.id, 'company_id': res.candidate_id.company_id.id, 'field_description': res.institute_name + ' Education Details has been uploaded', 'value_from': '', 'value_to': '', 'last_modified_datetime': last_modified_datetime, 'remarks': vals.get('remarks', '')})
        return res

    @api.model
    def check_duplicate_in_school_education(self, data):
        cr = self.env.cr
        result = {}
        error_message = []
        if 'education_type' in data and data['education_type'] and data['education_type'] in ('Higher', 'Secondary'):
            query = """ SELECT id FROM candidate_education_details """
            condition = """ WHERE education_type = '{0}' and employee_id = '{1}' """.format(data['education_type'], data['candidate_id'])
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
                self.env['candidate.education.details'].browse(int(data['id'])).write(data)
            else:
                self.env['candidate.education.details'].create(data)
            return True
        else:
            return is_duplicate_value_not_in_school_education

    def unlink(self):
        if self:
            for data in self:
                self.env['candidate.audit.trail'].create({'candidate_id': data.candidate_id.id, 'company_id': data.candidate_id.company_id.id, 'field_description': data.institute_name + ' Education Details has been deleted', 'value_from': '', 'value_to': '', 'last_modified_datetime': datetime.datetime.utcnow(), 'remarks': ''})
        res = super(candidate_education_details, self).unlink()
        return res

    @api.model
    def delete_education_details(self, data):
        self.env['candidate.education.details'].browse(int(data['education_details_id'])).unlink()
        return_data = self.env['candidate.education.details'].search_read([('candidate_id', '=', int(data['candidate_id']))], order='year_of_passing desc', fields=['education_certificate_file_name', 'education_certificate_file_size', 'education_document_file_name', 'education_document_file_size', 'id', 'candidate_id', 'institute_name', 'degree', 'specialization', 'marks_obtained', 'university_name', 'education_type', 'year_of_passing', 'from_date', 'to_date'])
        return return_data

    @api.model
    def get_document_file_data(self, data):
        attachment_data = self.env['ir.attachment'].search_read([('res_model', '=', 'candidate.education.details'), ('res_id', '=', int(data['doc_id'])), ('res_field', '=', data['doc_name'])], ['raw'])
        if attachment_data and len(attachment_data):
            attachment_data = base64.b64encode(attachment_data[0]['raw']).decode()
            return {'attachment_data': attachment_data}
        return {'attachment_data': False}